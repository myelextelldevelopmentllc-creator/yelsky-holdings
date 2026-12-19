"""Validate the pinned desktop inventory. This never certifies product behavior."""
from collections import Counter
import csv
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs/blueprint"


def read(name):
    with (DOCS / (name + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


class Reconciliation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = read("FEATURE_RECONCILIATION")

    def test_every_permanent_id_once(self):
        self.assertEqual(len(self.rows), 528)
        self.assertEqual(len({r["ID"] for r in self.rows}), 528)
        for filename in ("FEATURE_REGISTRY", "SPRINT_FEATURE_MATRIX", "FEATURE_SOURCE_COVERAGE"):
            self.assertCountEqual([(r["ID"], r["Feature"]) for r in self.rows],
                                  [(r["Feature ID"], r["Feature"]) for r in read(filename)])

    def test_pinned_checkpoint(self):
        self.assertEqual(sum(r["Main"] == "Pending" for r in self.rows), 447)
        self.assertEqual({r["ID"] for r in self.rows if r["Checkpoint"] != r["Main"]},
                         {"YEL-MACRO-061", "YEL-QUANT-023", "YEL-QUANT-026"})
        self.assertEqual(Counter(r["Checkpoint"] for r in self.rows),
                         {"Pending":444, "Partial":78, "Fixture verified":5, "Offline ledger tests pass":1})
        pending = [r for r in self.rows if r["Checkpoint"] == "Pending"]
        self.assertEqual(Counter(r["Implementation"] for r in pending),
                         {"Implemented":21, "Partial":121, "Offline":24, "Open PR":120, "Missing":158})
        self.assertEqual(Counter(r["Priority"] for r in pending), {"P0":16, "P1":161, "P2":260, "P3":7})

    def test_routes_and_evidence(self):
        opened = set()
        for row in self.rows:
            with self.subTest(feature=row["ID"]):
                for key in ("Workstream", "Scope", "Route", "Gate", "Action"):
                    self.assertTrue(row[key].strip())
                self.assertIn(row["Implementation"], {"Implemented", "Partial", "Offline", "Open PR", "Missing"})
                for key in ("Code", "History", "Tests"):
                    self.assertEqual(bool(row[key].strip()), row["Implementation"] != "Missing")
                if row["Implementation"] == "Open PR":
                    self.assertTrue(row["OpenPRs"])
                expected = {x for x in row["History"].split() if re.fullmatch(r"#\d+", x) and int(x[1:]) >= 238}
                self.assertEqual(set(row["OpenPRs"].split()), expected)
                opened.update(expected)
                for path in (row["Code"] + " " + row["Tests"]).split():
                    self.assertNotIn("..", Path(path).parts)
                    self.assertIn(Path(path).parts[0], ("tests", "scripts", "config", "research", "cloudflare"))
                    if not expected:
                        self.assertTrue((ROOT / path).is_file(), path)
        self.assertEqual(opened, {f"#{i}" for i in range(238, 259) if i != 249})

    def test_standard_and_local_work(self):
        suites = set("""proxy_review grant_review company_deadlines customs_districts macro_evidence hedge_candidates operating_screens country_fundamentals forecast_review economic_accounts release_analysis passage_review energy_assets constituent_review service_extracts""".split())
        batch = [r for r in self.rows if any(
            Path(t).stem.removeprefix("browser_") in suites for t in r["Tests"].split())]
        self.assertEqual(len(batch), 60)
        self.assertEqual(Counter((r["Gate"], r["Implementation"]) for r in batch), {
            ("Standard", "Open PR"): 45, ("Standard", "Partial"): 4,
            ("Service access", "Partial"): 6, ("Provider review", "Partial"): 5})
        self.assertEqual(Counter(r["Gate"] for r in self.rows if r["Implementation"] == "Missing"),
                         {"Provider review": 135, "Security review": 17,
                          "Visual review": 4, "Deferred access": 2})
        for row in batch:
            self.assertEqual(len(row["OpenPRs"].split()), 1)
            self.assertEqual(len(row["Tests"].split()), 4 if row["ID"] in {"YEL-INTEL-007", "YEL-INTEL-011", "YEL-INTEL-013", "YEL-INTEL-035"} else 2)
            self.assertEqual(row["Checkpoint"], "Pending")

    def test_deferred_access_is_not_completion(self):
        deferred = {r["ID"] for r in self.rows if r["Gate"] == "Deferred access"}
        self.assertEqual(deferred, {"YEL-INTEL-043", "YEL-ATLAS-075"})
        for r in self.rows:
            if r["ID"] in deferred:
                self.assertEqual(r["Implementation"], "Missing")

    def test_followup_local_scope(self):
        expected = {
            "venue_sessions": ("#245", "YEL-CORE-022"),
            "derivative_contracts": ("#243", "YEL-TERMINAL-053"),
            "agriculture": ("#238", "YEL-INTEL-035 YEL-MACRO-070"),
            "issuer_disclosures": ("#258", "YEL-EQUITY-039 YEL-INTEL-042 YEL-DEALS-033 YEL-DEALS-034"),
            "disclosure_events": ("#255", "YEL-INTEL-007 YEL-INTEL-011 YEL-INTEL-013"),
            "published_markets": ("#245", "YEL-EQUITY-042 YEL-DEALS-036 YEL-MACRO-062"),
            "fund_disclosures": ("#243", "YEL-TERMINAL-054"),
            "global_releases": ("#247", "YEL-MACRO-063 YEL-MACRO-064 YEL-MACRO-069 YEL-ATLAS-060 YEL-ATLAS-071"),
            "contract_comparison": ("#256", "YEL-EXPOSURE-016 YEL-EXPOSURE-025"),
            "deal_directory": ("#254", "YEL-DEALS-007 YEL-DEALS-009 YEL-DEALS-010 YEL-DEALS-011 YEL-DEALS-015 YEL-DEALS-016"),
            "debt_directory": ("#242", "YEL-DEALS-018 YEL-DEALS-028 YEL-DEALS-037"),
            "intraday_sample": ("#241", "YEL-TERMINAL-056 YEL-TERMINAL-057"),
            "option_risk": ("#250", "YEL-RISK-023 YEL-RISK-024 YEL-TERMINAL-061"),
            "position_reports": ("#245", "YEL-EQUITY-009 YEL-EQUITY-010 YEL-EQUITY-011"),
            "grid_intervals": ("#247", "YEL-ATLAS-072 YEL-ATLAS-073 YEL-ATLAS-074"),
            "fund_operations": ("#243", "YEL-TERMINAL-060 YEL-TERMINAL-064 YEL-TERMINAL-065"),
            "portfolio_reports": ("#258", "YEL-EQUITY-001 YEL-EQUITY-002 YEL-EQUITY-004 YEL-EQUITY-005 YEL-EQUITY-035"),
        }
        by_id = {r["ID"]: r for r in self.rows}
        counts = Counter()
        for suite, (pr, ids) in expected.items():
            for fid in ids.split():
                row = by_id[fid]
                self.assertEqual(row["Implementation"], "Partial")
                self.assertEqual(row["OpenPRs"], pr)
                self.assertIn(f"tests/test_{suite}.cjs", row["Tests"].split())
                self.assertIn(f"tests/browser_{suite}.py", row["Tests"].split())
                counts[row["Priority"], row["Gate"]] += 1
        self.assertEqual(counts, {("P1", "Provider review"): 18, ("P2", "Standard"): 4, ("P2", "Provider review"): 28})
        self.assertFalse(any(r["Priority"] == "P1" and r["Gate"] == "Provider review"
                             and r["Implementation"] == "Missing" for r in self.rows))
