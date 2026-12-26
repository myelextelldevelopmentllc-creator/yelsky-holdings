"""Read-only audit of generated Graphite exports and independent SEC sources."""
from copy import deepcopy
import csv
from datetime import date
import json
import unittest

from research.report import build_report
from scripts.audits.issuer_evidence import annual, audit, evidence, index_url


AMENDMENT = "0000320193-26-000003"


class IssuerEvidenceTests(unittest.TestCase):
    def setUp(self):
        from test_sec_market_caps import SecCapTests

        case = SecCapTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        self.db = case.db
        self.parent = case.case.path
        # Other suites use placeholders. Give this isolated SEC report
        # distinct synthetic annual receipts, including its later amendment.
        self.db.executemany("UPDATE financial_facts SET accession=? WHERE accession=?", [
            ("0000320193-25-000002", "accession-2025"),
            ("0000320193-26-000002", "accession-2026"),
            (AMENDMENT, "future-amendment")])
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
        self.assertEqual(revision["after"]["accession"], AMENDMENT)
        for invalid in (next_day, filing_day):
            with self.assertRaisesRegex(ValueError, "earlier cutoff"):
                audit(filing_day, invalid)

    def test_repeated_value_with_different_source(self):
        self.db.execute("UPDATE financial_facts SET value_json='120' WHERE accession=?", (AMENDMENT,))
        changes = audit(self.build("2026-12-02"), self.site)["comparison"]["changes"]
        self.assertEqual([item["kind"] for item in changes], ["source"])

    def test_snapshot_and_build_mixing(self):
        self.mutate(self.site / "refresh.json", lambda m: m.update(as_of="2026-11-18"), "Manifest")
        self.mutate(self.chunk, lambda c: c.update(build_id="unrelated"), "Chunk identity")
        self.mutate(self.chunk, lambda c: c["rows"].pop(), "Chunk identity")
        self.mutate(self.chunk, lambda c: c["rows"][1].update(ticker="AAPL"), "Duplicate")
        self.mutate(self.history, lambda h: h.update(snapshot_id="stale"), "History snapshot")
        self.mutate(self.chunk, lambda c: c["rows"][0].update(history_path="../other"), "history path")

    def test_annual_files_are_bound_to_the_exact_same_day_build(self):
        current = json.loads(self.history.read_text())
        self.assertEqual(current["build_id"], json.loads(self.chunk.read_text())["build_id"])
        self.mutate(self.history, lambda h: h.pop("cik"), "History issuer")
        self.mutate(self.history, lambda h: h.pop("build_id"), "History build")
        self.mutate(self.history, lambda h: h.update(build_id=None), "History build")
        # Same input, date and CIK. An independent publication still has
        # a distinct edition even when the financial statements agree.
        self.build("2026-11-17")
        newer = json.loads(self.history.read_text())
        self.assertEqual(current["snapshot_id"], newer["snapshot_id"])
        self.assertEqual(current["history"], newer["history"])
        self.assertNotEqual(current["build_id"], newer["build_id"])
        self.mutate(self.history, lambda h: h.update(current), "History build")
        self.assertEqual(audit(self.site)["issuers"], 2)

    def test_declared_edition_needs_the_same_root_as_the_audited_history(self):
        path = self.site / "index.html"
        html = path.read_text()
        start = html.index("const report=") + len("const report=")
        report, end = json.JSONDecoder().raw_decode(html, start)
        self.assertEqual(report["financial_history_root"], "index-financials")
        for root in [None, "", "other-financials", "../index-financials", [], "absent"]:
            changed = dict(report, financial_history_root=root)
            if root == "absent":
                changed.pop("financial_history_root")
            path.write_text(html[:start] + json.dumps(changed) + html[end:])
            try:
                with self.assertRaisesRegex(ValueError, "Financial history root"):
                    audit(self.site)
            finally:
                path.write_text(html)

    def test_annual_archive_conflicts_and_late_values(self):
        self.mutate(self.history, lambda h: h["history"][0]["values"].update(assets=99), "Annual value")
        self.mutate(self.history, lambda h: h["history"][1]["evidence"]["revenue"].update(
            filed="2026-11-17"), "Ineligible")
        self.mutate(self.history, lambda h: h["history"][1]["values"].update(free_cash_flow=0),
                    "Free cash flow")
        self.mutate(self.history, lambda h: h["history"][1]["evidence"].pop("capex"), "Missing annual")

    def cash_packet(self):
        row = json.loads(self.chunk.read_text())["rows"][0]
        periods = json.loads(self.history.read_text())["history"]
        # Apply mutations to both copies so the arithmetic audit must decide.
        row.update(metrics=periods[0]["values"], evidence=periods[0]["evidence"],
                   period_starts=periods[0]["period_starts"])
        return row, periods, date(2026, 11, 17)

    def test_valid_pairs_need_a_finite_cash_result_even_in_legacy_history(self):
        for legacy in (False, True):
            for index in (0, 1):
                packet = self.cash_packet()
                row, periods, _ = packet
                if legacy:
                    row.pop("period_starts")
                    for period in periods:
                        period.pop("period_starts")
                self.assertEqual(len(annual(*packet)), 14)
                values = periods[index]["values"]
                for wrong in (None, False, 0, "16", float("inf")):
                    with self.subTest(legacy=legacy, year=index, wrong=wrong):
                        values["free_cash_flow"] = wrong
                        with self.assertRaises(ValueError):
                            annual(*packet)
                values.pop("free_cash_flow")
                with self.assertRaisesRegex(ValueError, "Missing free cash flow"):
                    annual(*packet)

    def test_signed_payment_and_different_receipts_require_explicit_withholding(self):
        for change in ("signed", "receipt", "filing_date", "start", "short", "unproved"):
            for index in (0, 1):
                with self.subTest(change=change, year=index):
                    packet = self.cash_packet()
                    p = packet[1][index]
                    amounts = p["values"]
                    if change == "signed":
                        amounts["capex"] *= -1
                        p["evidence"]["capex"]["value"] = amounts["capex"]
                    elif change == "receipt":
                        p["evidence"]["capex"]["accession"] = "0000320193-26-000034"
                    elif change == "filing_date":
                        p["evidence"]["capex"]["filed"] = f"{2026-index}-11-02"
                    elif change == "start":
                        p["period_starts"]["capex"] = f"{2025-index}-10-02"
                        p["evidence"]["capex"]["start"] = p["period_starts"]["capex"]
                    elif change == "short":
                        for field in ("operating_cash", "capex"):
                            p["period_starts"][field] = f"{2025-index}-11-01"
                            p["evidence"][field]["start"] = p["period_starts"][field]
                    else:
                        p["period_starts"].pop("capex")
                        # Reproduce the legacy receipt with an unproved start.
                        p["evidence"]["capex"].pop("start")
                        p["evidence"]["capex"].pop("value")
                    amounts["free_cash_flow"] = None
                    self.assertEqual(len(annual(*packet)), 14)
                    amounts["free_cash_flow"] = amounts["operating_cash"] - amounts["capex"]
                    with self.assertRaisesRegex(ValueError, "Free cash flow"):
                        annual(*packet)

    def test_real_publisher_withholds_signed_amount_without_hiding_the_observation(self):
        self.db.execute("UPDATE financial_facts SET value_json='-6' WHERE tag=? AND end_date=?",
                        ("PaymentsToAcquirePropertyPlantAndEquipment", "2026-09-30"))
        site = self.build("2026-11-18")
        exported = json.loads((site / "index-data/chunk-0000.json").read_text())["rows"][0]
        self.assertIsNone(exported["metrics"]["free_cash_flow"])
        self.assertEqual(exported["metrics"]["capex"], -6)
        self.assertEqual(audit(site)["annual_facts"], 14)
        with (site / "index.csv").open() as stream:
            self.assertEqual(next(csv.DictReader(stream))["free_cash_flow_usd"], "")

    def test_malformed_receipts_remain_invalid_when_the_derived_amount_is_blank(self):
        for patch in ({"accession": "broken"}, {"accession": "0000000000-26-000000"},
                      {"cik": "0000789019"}, {"unit": "EUR"}, {"form": "10-Q"},
                      {"start": "2025-02-29"}, {"end": "2026-09-29"}):
            for amount in (16, None):
                with self.subTest(patch=patch, amount=amount):
                    packet = self.cash_packet()
                    p = packet[1][0]
                    p["evidence"]["capex"].update(patch)
                    p["values"]["free_cash_flow"] = amount
                    with self.assertRaises(ValueError):
                        annual(*packet)
        packet = self.cash_packet()
        packet[0]["period_starts"] = deepcopy(packet[0]["period_starts"])
        packet[0]["period_starts"].pop("capex")
        with self.assertRaises(ValueError):
            annual(*packet)
        self.mutate(self.history, lambda h: h.update(cik="0000789019"), "History issuer")

    def test_zero_outlay_and_negative_operating_cash_still_support_a_result(self):
        packet = self.cash_packet()
        period = packet[1][0]
        period.update(cik=320193)
        period["evidence"]["operating_cash"].update(cik="320193")
        period["values"].update(operating_cash=-7, capex=0, free_cash_flow=-7)
        period["evidence"]["operating_cash"]["value"] = -7
        period["evidence"]["capex"]["value"] = 0
        self.assertEqual(len(annual(*packet)), 14)
        period["values"]["free_cash_flow"] = None
        with self.assertRaisesRegex(ValueError, "Free cash flow"):
            annual(*packet)

    def test_legacy_annual_packet_cannot_publish_signed_or_mixed_fcf(self):
        for outlay, receipt in ((-6, "0000320193-26-000002"), (6, "0000320193-26-000004")):
            packet = self.cash_packet()
            row, periods, _ = packet
            row.pop("period_starts")
            for period in periods:
                period.pop("period_starts")
                for proof in period["evidence"].values():
                    for key in ("value", "start", "form", "end", "currency", "unit", "taxonomy", "cik"):
                        proof.pop(key, None)
            row["metrics"].update(capex=outlay, free_cash_flow=22-outlay)
            row["evidence"]["capex"]["accession"] = receipt
            with self.assertRaisesRegex(ValueError, "Free cash flow"):
                annual(*packet)
            row["metrics"]["free_cash_flow"] = None
            self.assertEqual(len(annual(*packet)), 14)

    def test_ineligible_event_and_trailing_facts(self):
        self.mutate(self.chunk, lambda c: c["rows"][0].update(
            event_evidence=[{"filing_date": "2026-11-17"}]), "Event outside")
        self.mutate(self.chunk, lambda c: c["rows"][0].update(trailing={
            "status": "available", "period_end": "2026-09-30",
            "evidence": {"current": [{"filed": "2026-10-12"}, {"filed": "2026-11-18"}]}}), "Ineligible")

    def test_quarter_and_shares_are_independent(self):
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
