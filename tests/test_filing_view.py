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
