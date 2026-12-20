import unittest
import tempfile
import json
import zipfile
from pathlib import Path

from research.bulk import _selected_facts, import_bulk
from research.database import import_companyfacts, import_submissions
from research.filing_view import latest_quarterly_filing
from research.report import build_report
from test_research import ResearchTests, meta
from test_pipeline import SUBMISSIONS


class FilingViewTests(unittest.TestCase):
    def setUp(self):
        self.case = ResearchTests()
        self.case.setUp()
        self.db = self.case.db
        self.accn = "0000320193-26-000099"
        filing = dict(SUBMISSIONS, filings={"recent": {
            "accessionNumber": [self.accn], "form": ["10-Q"],
            "filingDate": ["2026-11-10"], "reportDate": ["2026-09-30"],
            "acceptanceDateTime": ["2026-11-10T12:00:00.000Z"],
            "primaryDocument": ["quarter.htm"]}})
        import_submissions(self.db, filing, meta(filing))
        def point(value, unit="USD", start=None, end="2026-09-30"):
            return {"val": value, "end": end, "accn": self.accn,
                    "form": "10-Q", "filed": "2026-11-10", **({"start": start} if start else {})}
        data = {"cik": 320193, "facts": {"us-gaap": {
            "Revenues": {"units": {"USD": [point(20, start="2026-07-01"), point(60, start="2026-01-01")]}},
            "Assets": {"units": {"USD": [point(100)]}},
            "WeightedAverageNumberOfDilutedSharesOutstanding": {"units": {"shares": [point(10, start="2026-07-01"), point(11, start="2026-01-01")]}},
        }, "dei": {"EntityCommonStockSharesOutstanding": {"units": {"shares": [point(9, end="2026-10-20")]}}}}}
        selected = _selected_facts(data, "2024-01-01")
        self.raw_facts = data
        self.assertEqual(len(selected["facts"]["us-gaap"]["WeightedAverageNumberOfDilutedSharesOutstanding"]["units"]["shares"]), 2)
        import_companyfacts(self.db, selected, meta(selected))

    def tearDown(self):
        self.case.tearDown()

    def test_cutoff_context_and_share_basis(self):
        self.assertEqual(latest_quarterly_filing(self.db, "0000320193", "2026-11-10")["status"], "unavailable")
        view = latest_quarterly_filing(self.db, "0000320193", "2026-11-12")
        self.assertEqual(view["accession"], self.accn)
        facts = {(f["key"], f["basis"]): f["value"] for f in view["facts"]}
        self.assertEqual(facts[("revenue", "three_months")], 20)
        self.assertEqual(facts[("revenue", "year_to_date")], 60)
        self.assertEqual(facts[("shares_outstanding", "point_in_time")], 9)
        self.assertEqual(facts[("diluted_weighted_average_shares", "three_months")], 10)
        self.assertEqual(facts[("diluted_weighted_average_shares", "year_to_date")], 11)
        self.assertNotEqual(facts[("shares_outstanding", "point_in_time")], facts[("diluted_weighted_average_shares", "three_months")])

    def add_comparison(self, **changes):
        point = {"val": 42, "accn": self.accn, "form": "10-Q", "filed": "2026-11-10",
                 "start": "2025-01-01", "end": "2025-09-30"}
        point.update(changes)
        packet = {"cik": 320193, "facts": {"us-gaap": {
            "Revenues": {"units": {"USD": [point]}}}}}
        import_companyfacts(self.db, packet, meta(packet))

    def test_prior_flows_remain_separate_from_current_quarter_and_shares(self):
        def view():
            return latest_quarterly_filing(self.db, "0000320193", "2026-11-11")

        initial = view()
        self.assertEqual(initial["comparative_facts"], [])
        self.add_comparison()
        self.add_comparison(start="2025-07-01", val=16)
        # A matching repeated SEC frame is not a second economic observation.
        self.add_comparison(frame="CY2025Q3YTD")
        result = view()
        self.assertEqual(result["cik"], "0000320193")
        self.assertEqual(initial["facts"], result["facts"])
        prior = {f["basis"]: f for f in result["comparative_facts"]}
        self.assertEqual(len(result["comparative_facts"]), 2)
        self.assertEqual(prior["three_months"]["value"], 16)
        self.assertEqual(prior["year_to_date"], {
            "key": "revenue", "tag": "Revenues", "value": 42, "unit": "USD",
            "taxonomy": "us-gaap", "cik": "0000320193", "form": "10-Q",
            "start": "2025-01-01", "end": "2025-09-30", "basis": "year_to_date",
            "filed": "2026-11-10", "accession": self.accn,
        })
        same_day = latest_quarterly_filing(self.db, "0000320193", "2026-11-10")
        self.assertEqual(same_day["status"], "unavailable")
        self.assertNotIn("comparative_facts", same_day)

    def test_comparison_requires_one_consistent_current_and_prior_amount(self):
        self.add_comparison()
        self.add_comparison(frame="conflicting", val=43)
        view = latest_quarterly_filing(self.db, "0000320193", "2026-11-11")
        self.assertEqual(view["comparative_facts"], [])
        self.add_comparison(frame="conflicting", val=42)
        self.add_comparison(start="2026-01-01", end="2026-09-30", frame="second-current", val=61)
        view = latest_quarterly_filing(self.db, "0000320193", "2026-11-11")
        self.assertEqual(view["comparative_facts"], [])

    def test_comparison_rejects_mismatched_forms_accessions_and_periods(self):
        self.add_comparison(form="10-Q/A")
        self.add_comparison(accn="0000320193-25-000098", filed="2025-11-04")
        self.add_comparison(start="2024-01-01", end="2024-09-30")
        self.add_comparison(start="2025-07-01", end="2025-09-30", filed="2026-11-09")
        view = latest_quarterly_filing(self.db, "0000320193", "2026-11-11")
        self.assertEqual(view["comparative_facts"], [])
        self.add_comparison()
        # Another YTD start in the same submission makes the comparison ambiguous.
        self.add_comparison(start="2025-01-02")
        view = latest_quarterly_filing(self.db, "0000320193", "2026-11-11")
        self.assertEqual(view["comparative_facts"], [])

    def test_comparisons_flow_through_published_report(self):
        self.add_comparison()
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "index.html"
            build_report(self.db, path, "2026-11-12")
            raw = path.read_text(encoding="utf-8").split("const report=", 1)[1].split(";\nconst $", 1)[0]
            issuer = next(row for row in json.loads(raw)["rows"] if row["cik"] == "0000320193")
            quarterly = issuer["quarterly_filing"]
            self.assertEqual(quarterly["comparative_facts"][0]["value"], 42)
            self.assertEqual(quarterly["comparative_facts"][0]["accession"], self.accn)

    def test_published_snapshot_indexes_only_selected_document(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "index.html"
            build_report(self.db, path, "2026-11-12")
            index = json.loads((path.parent / "filing-index.json").read_text())
            self.assertEqual(index["filings"]["0000320193"][self.accn], "quarter.htm")

    def test_bulk_import_counts_usd_facts_when_share_units_are_present(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            submissions, facts = root / "submissions.zip", root / "companyfacts.zip"
            with zipfile.ZipFile(submissions, "w") as archive:
                archive.writestr("CIK0000320193.json", json.dumps(SUBMISSIONS))
            with zipfile.ZipFile(facts, "w") as archive:
                archive.writestr("CIK0000320193.json", json.dumps(self.raw_facts))
            result = import_bulk(self.db, submissions, facts, as_of="2026-11-15", limit=1)
            self.assertEqual(result["facts_with_rows"], 1)
            self.assertEqual(result["failures"], [])


if __name__ == "__main__":
    unittest.main()
