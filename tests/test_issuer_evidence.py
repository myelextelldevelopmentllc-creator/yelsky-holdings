"""Read-only audit of generated Graphite exports and independent SEC sources."""
import csv
import json
import unittest

from research.report import build_report
from scripts.audits.issuer_evidence import audit, evidence, index_url


class IssuerEvidenceTests(unittest.TestCase):
    def setUp(self):
        from test_sec_market_caps import SecCapTests

        case = SecCapTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        self.db = case.db
        self.parent = case.case.path
        self.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        self.site = self.build("2026-11-17")
        self.chunk = self.site / "index-data/chunk-0000.json"
        self.history = self.site / "index-financials/0000320193.json"

    def build(self, cutoff):
        site = self.parent / cutoff
        build_report(self.db, site / "index.html", cutoff, external_data=True)
        html = (site / "index.html").read_text()
        data, _ = json.JSONDecoder().raw_decode(html.split("const report=", 1)[1])
        manifest = {field: data[field] for field in ("as_of", "snapshot_id", "build_commit", "sec_issuers")}
        manifest.update(release_policy="sec_issuers_v1", symbols=data["row_count"])
        (site / "refresh.json").write_text(json.dumps(manifest))
        return site

    def mutate(self, path, change, expected):
        original = path.read_text()
        obj = json.loads(original)
        change(obj)
        path.write_text(json.dumps(obj))
        try:
            with self.assertRaisesRegex(ValueError, expected):
                audit(self.site)
        finally:
            path.write_text(original)

    def test_generated_coverage_keeps_missing_values_separate(self):
        before = {path: path.read_bytes() for path in self.site.rglob("*") if path.is_file()}
        result = audit(self.site)
        self.assertEqual(result["symbols"], 2)
        self.assertEqual(result["issuers"], 2)
        self.assertEqual(result["issuers_with_reported_shares"], 1)
        self.assertEqual(result["issuers_with_quarterly_filing"], 0)
        self.assertEqual(result["issuers_with_annual_period"], 1)
        self.assertEqual(result["annual_facts"], 14)
        self.assertEqual(before, {path: path.read_bytes() for path in self.site.rglob("*") if path.is_file()})

    def test_amendment_becomes_eligible_only_after_filing(self):
        filing_day = self.build("2026-12-01")
        next_day = self.build("2026-12-02")
        self.assertEqual(audit(filing_day, self.site)["comparison"]["changes"], [])
        result = audit(next_day, filing_day)["comparison"]
        self.assertEqual(result["comparable_facts"], 14)
        self.assertEqual(len(result["changes"]), 1)
        revision = result["changes"][0]
        self.assertEqual(revision["kind"], "value")
        self.assertEqual(revision["metric"], "revenue")
        self.assertEqual(revision["before"]["value"], 120)
        self.assertEqual(revision["after"]["value"], 999)
        self.assertEqual(revision["after"]["accession"], "future-amendment")
        for invalid in (next_day, filing_day):
            with self.assertRaisesRegex(ValueError, "earlier cutoff"):
                audit(filing_day, invalid)

    def test_repeated_value_with_different_source(self):
        self.db.execute("UPDATE financial_facts SET value_json='120' WHERE accession='future-amendment'")
        changes = audit(self.build("2026-12-02"), self.site)["comparison"]["changes"]
        self.assertEqual([item["kind"] for item in changes], ["source"])

    def test_snapshot_and_build_mixing(self):
        self.mutate(self.site / "refresh.json", lambda m: m.update(as_of="2026-11-18"), "Manifest")
        self.mutate(self.chunk, lambda c: c.update(build_id="unrelated"), "Chunk identity")
        self.mutate(self.chunk, lambda c: c["rows"].pop(), "Chunk identity")
        self.mutate(self.chunk, lambda c: c["rows"][1].update(ticker="AAPL"), "Duplicate")
        self.mutate(self.history, lambda h: h.update(snapshot_id="stale"), "History snapshot")
        self.mutate(self.chunk, lambda c: c["rows"][0].update(history_path="../other"), "history path")

    def test_annual_archive_conflicts_and_late_values(self):
        self.mutate(self.history, lambda h: h["history"][0]["values"].update(assets=99), "Annual value")
        self.mutate(self.history, lambda h: h["history"][1]["evidence"]["revenue"].update(
            filed="2026-11-17"), "Ineligible")
        self.mutate(self.history, lambda h: h["history"][1]["values"].update(free_cash_flow=0),
                    "Free cash flow")
        self.mutate(self.history, lambda h: h["history"][1]["evidence"].pop("capex"), "Missing annual")

    def test_ineligible_event_and_trailing_facts(self):
        self.mutate(self.chunk, lambda c: c["rows"][0].update(
            event_evidence=[{"filing_date": "2026-11-17"}]), "Event outside")
        self.mutate(self.chunk, lambda c: c["rows"][0].update(trailing={
            "status": "available", "period_end": "2026-09-30",
            "evidence": {"current": [{"filed": "2026-10-12"}, {"filed": "2026-11-18"}]}}), "Ineligible")

    def test_quarter_and_shares_are_independent(self):
        from datetime import date
        row = json.loads(self.chunk.read_text())["rows"][0]
        cutoff = date(2026, 11, 17)
        accession = "0000320193-26-000099"
        q = row["quarterly_filing"] = {
            "status": "available", "form": "10-Q", "period_end": "2026-09-30", "filed": "2026-11-09",
            "accession": accession, "source_url": index_url(row["cik"], accession) + "l", "facts": []}
        evidence(row, cutoff)
        q["form"] = "10-K"
        with self.assertRaisesRegex(ValueError, "quarterly form"):
            evidence(row, cutoff)
        q["form"] = "10-Q/A"
        evidence(row, cutoff)
        q["facts"].append({"accession": row["reported_shares"]["accession"], "filed": q["filed"]})
        with self.assertRaisesRegex(ValueError, "Quarterly filing mismatch"):
            evidence(row, cutoff)
        q["facts"].clear()
        for bad in (q["source_url"], index_url("0000789019", row["reported_shares"]["accession"])):
            row["reported_shares"]["filing_url"] = bad
            with self.assertRaisesRegex(ValueError, "Wrong share index"):
                evidence(row, cutoff)

    def test_sec_export_rejects_price_contamination(self):
        self.mutate(self.chunk, lambda c: c["rows"][0].update(market_price={"close": 0}), "market data")
        path = self.site / "index.csv"
        path.write_text(path.read_text().replace("16.0,,", "16.0,800,"))
        with self.assertRaisesRegex(ValueError, "market data"):
            audit(self.site)

    def test_ambiguous_json_and_csv_are_rejected(self):
        original = self.chunk.read_text()
        self.chunk.write_text('{"rows":[],' + original[1:])
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            audit(self.site)
        self.chunk.write_text(original)
        path = self.site / "index.csv"
        path.write_text(path.read_text().replace("issuer_name,", "ticker,"))
        with self.assertRaisesRegex(ValueError, "duplicate CSV"):
            audit(self.site)

    def test_csv_and_json_must_agree(self):
        path = self.site / "index.csv"
        original = path.read_text()
        for wrong in (original.replace("100.0,", "101.0,", 1), original.replace("-index.htm", ""),
                      original.replace("2026-10-20", "2026-10-21"), original + original):
            path.write_text(wrong)
            with self.assertRaisesRegex(ValueError, "CSV"):
                audit(self.site)

    def test_csv_identity_and_market_provenance(self):
        self.mutate(self.chunk, lambda c: c["rows"][0].update(market_cap_date="2026-10-01"), "market data")
        path = self.site / "index.csv"
        with path.open(newline="") as f:
            reader = csv.DictReader(f)
            rows = list(reader)
        for field in ("issuer_name", "sic", "daily_close_source", "market_cap_source",
                      "market_cap_estimated", "quality_score", "growth_reason"):
            with self.subTest(field=field):
                with path.open("w", newline="") as f:
                    writer = csv.DictWriter(f, fieldnames=reader.fieldnames)
                    writer.writeheader()
                    writer.writerows([rows[0] | {field: "changed"}, *rows[1:]])
                with self.assertRaisesRegex(ValueError, "CSV"):
                    audit(self.site)

    def test_escaped_issuer_name_matches_report_writer(self):
        self.db.execute("UPDATE listing_observations SET security_name='  =Test, Inc.'")
        self.assertEqual(audit(self.build("2026-11-18"))["issuers"], 2)
