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
                         {"Implemented":21, "Partial":272, "Offline":11, "Open PR":120, "Missing":20})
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
        self.assertEqual(opened, {f"#{i}" for i in range(238, 260) if i != 249})

    def test_standard_and_local_work(self):
        suites = set("""proxy_review grant_review company_deadlines customs_districts macro_evidence hedge_candidates operating_screens country_fundamentals forecast_review economic_accounts release_analysis passage_review energy_assets constituent_review service_extracts""".split())
        batch = [r for r in self.rows if any(
            Path(t).stem.removeprefix("browser_") in suites for t in r["Tests"].split())]
        self.assertEqual(len(batch), 60)
        self.assertEqual(Counter((r["Gate"], r["Implementation"]) for r in batch), {
            ("Standard", "Open PR"): 45, ("Standard", "Partial"): 4,
            ("Service access", "Partial"): 6, ("Provider review", "Partial"): 5})
        self.assertEqual(Counter(r["Gate"] for r in self.rows if r["Implementation"] == "Missing"),
                         {"Security review": 14,
                          "Visual review": 4, "Deferred access": 2})
        for row in batch:
            self.assertEqual(len(row["OpenPRs"].split()), 1)
            self.assertEqual(len(row["Tests"].split()), 4 if row["ID"] in {"YEL-INTEL-007", "YEL-INTEL-011", "YEL-INTEL-013", "YEL-INTEL-035", "YEL-MACRO-026"} else 2)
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

    def test_manual_desktop_evidence(self):
        expected = {
            "crop_trade": ("#238", "YEL-MACRO-073 YEL-MACRO-074"),
            "labor_vintages": ("#238", "YEL-MACRO-066"),
            "futures_curve": ("#243", "YEL-TERMINAL-062 YEL-TERMINAL-063"),
            "command_directory": ("#246", "YEL-CORE-014 YEL-UI-002 YEL-UI-003 YEL-UI-017 YEL-UI-020 YEL-UI-021 YEL-UI-023 YEL-UI-024"),
            "evidence_lab": ("#246", "YEL-UI-012 YEL-UI-015 YEL-UI-016"),
            "annual_receipts": ("#242", "YEL-TERMINAL-014 YEL-TERMINAL-015 YEL-TERMINAL-016 YEL-TERMINAL-022 YEL-TERMINAL-023 YEL-UI-008 YEL-UI-024"),
            "issuer_roles": ("#258", "YEL-EQUITY-015 YEL-EQUITY-016 YEL-EQUITY-020 YEL-EQUITY-021 YEL-EQUITY-022 YEL-EQUITY-033 YEL-EQUITY-017"),
            "ownership_events": ("#258", "YEL-EQUITY-003 YEL-EQUITY-006 YEL-EQUITY-007 YEL-EQUITY-012"),
            "public_awards": ("#258", "YEL-EQUITY-025 YEL-EQUITY-026 YEL-INTEL-016 YEL-INTEL-017 YEL-INTEL-018 YEL-INTEL-049"),
            "port_activity": ("#247", "YEL-ATLAS-017 YEL-ATLAS-018 YEL-ATLAS-019 YEL-ATLAS-021 YEL-ATLAS-022 YEL-ATLAS-023 YEL-ATLAS-024"),
            "corridor_activity": ("#247", "YEL-ATLAS-025 YEL-ATLAS-026 YEL-ATLAS-027 YEL-ATLAS-028 YEL-ATLAS-081"),
            "air_activity": ("#247", "YEL-ATLAS-034 YEL-ATLAS-035 YEL-ATLAS-078 YEL-ATLAS-079 YEL-ATLAS-080"),
            "transport_intensity": ("#247", "YEL-ATLAS-036 YEL-ATLAS-082"),
            "transport_costs": ("#247", "YEL-TERMINAL-055 YEL-MACRO-071 YEL-EXPOSURE-035"),
            "fisheries": ("#247", "YEL-ATLAS-076 YEL-ATLAS-077 YEL-INTEL-046 YEL-INTEL-047 YEL-INTEL-048 YEL-EXPOSURE-034"),
            "publication_trends": ("#251", "YEL-INTEL-003 YEL-INTEL-030 YEL-INTEL-031"),
            "regulator_notices": ("#251", "YEL-INTEL-020 YEL-INTEL-021 YEL-INTEL-022 YEL-INTEL-025 YEL-INTEL-045 YEL-EQUITY-028"),
            "public_health": ("#251", "YEL-INTEL-023 YEL-INTEL-024 YEL-INTEL-050"),
            "innovation_records": ("#251", "YEL-INTEL-019 YEL-INTEL-032 YEL-INTEL-033 YEL-INTEL-034 YEL-INTEL-044 YEL-EQUITY-027"),
            "project_records": ("#251", "YEL-INTEL-036 YEL-INTEL-037 YEL-INTEL-038"),
            "earth_catalog": ("#257", "YEL-ATLAS-037 YEL-ATLAS-056 YEL-ATLAS-068"),
            "surface_observations": ("#257", "YEL-ATLAS-039 YEL-ATLAS-041 YEL-ATLAS-044 YEL-ATLAS-048 YEL-ATLAS-050 YEL-ATLAS-051 YEL-ATLAS-052 YEL-ATLAS-053 YEL-ATLAS-061 YEL-ATLAS-062 YEL-ATLAS-064 YEL-ATLAS-065 YEL-ATLAS-067"),
            "area_anomalies": ("#257", "YEL-ATLAS-049 YEL-ATLAS-054 YEL-ATLAS-057 YEL-ATLAS-063"),
            "generation_mix": ("#257", "YEL-ATLAS-046 YEL-ATLAS-047 YEL-ATLAS-070"),
            "climate_ensembles": ("#257", "YEL-ATLAS-066 YEL-EXPOSURE-030 YEL-EXPOSURE-033"),
            "activity_validation": ("#257", "YEL-ATLAS-038 YEL-ATLAS-045 YEL-MACRO-050"),
            "asset_register": ("#247", "YEL-ATLAS-004 YEL-ATLAS-005 YEL-ATLAS-006 YEL-ATLAS-007 YEL-ATLAS-011 YEL-ATLAS-012 YEL-ATLAS-013 YEL-ATLAS-014 YEL-ATLAS-015"),
            "flight_reports": ("#247", "YEL-ATLAS-029 YEL-ATLAS-031"),
            "trade_exposure": ("#253", "YEL-EXPOSURE-026 YEL-EXPOSURE-027 YEL-EXPOSURE-029 YEL-EXPOSURE-031 YEL-MACRO-042"),
            "policy_series": ("#253", "YEL-MACRO-021 YEL-MACRO-023 YEL-MACRO-024 YEL-MACRO-049 YEL-EXPOSURE-028"),
            "issuer_directory": ("#252", "YEL-EQUITY-014 YEL-EQUITY-019 YEL-EQUITY-023 YEL-EQUITY-024 YEL-EQUITY-029 YEL-EQUITY-030 YEL-EQUITY-036"),
            "owner_pairs": ("#252", "YEL-EQUITY-032"),
            "digital_supply": ("#245", "YEL-DIGITAL-002 YEL-DIGITAL-005 YEL-DIGITAL-008"),
            "digital_liquidity": ("#245", "YEL-DIGITAL-003 YEL-DIGITAL-004 YEL-DIGITAL-006 YEL-DIGITAL-007"),
        }
        by_id = {r["ID"]: r for r in self.rows}
        covered = set()
        for suite, (pr, ids) in expected.items():
            for fid in ids.split():
                row = by_id[fid]
                covered.add(fid)
                status = "Open PR" if fid in {"YEL-UI-023", "YEL-UI-024"} else "Partial"
                self.assertEqual(row["Implementation"], status)
                self.assertIn(pr, row["OpenPRs"].split())
                self.assertIn(f"tests/test_{suite}.cjs", row["Tests"].split())
                self.assertIn(f"tests/browser_{suite}.py", row["Tests"].split())
        self.assertEqual(len(covered), 153)
        self.assertEqual(Counter(by_id[fid]["Gate"] for fid in covered),
                         {"Standard": 15, "Provider review": 135, "Security review": 3})
        self.assertEqual(Counter(r["Implementation"] for r in self.rows),
                         {"Implemented": 31, "Partial": 340, "Offline": 12, "Open PR": 125, "Missing": 20})

    def test_desktop_partial_followup(self):
        suites = {
            "panel_dock": ("#246", "cjs", "YEL-UI-004 YEL-UI-005 YEL-UI-006 YEL-UI-007 YEL-UI-020 YEL-UI-021"),
            "identifier_desk": ("#243", "cjs", "YEL-UI-028 YEL-EQUITY-037 YEL-UI-027"),
            "charge_review": ("#238", "mjs", "YEL-UI-029 YEL-DEALS-030"),
            "period_bridge": ("#242", "cjs", "YEL-TERMINAL-014 YEL-TERMINAL-015 YEL-TERMINAL-016 YEL-TERMINAL-017 YEL-UI-008"),
            "source_spread": ("#241", "cjs", "YEL-UI-031"),
        }
        seen = set()
        for name, (pr, ext, ids) in suites.items():
            matches = [r for r in self.rows if f"tests/browser_{name}.py" in r["Tests"].split()]
            self.assertCountEqual([r["ID"] for r in matches], ids.split())
            for row in matches:
                self.assertIn(pr, row["OpenPRs"].split())
                self.assertIn(f"tests/test_{name}.{ext}", row["Tests"].split())
                self.assertEqual(row["Implementation"], "Open PR" if row["ID"] == "YEL-UI-005" else "Partial")
                seen.add(row["ID"])
        self.assertEqual(len(seen), 17)

    def test_published_data_evidence_keeps_gates(self):
        suites = {
            "labor": ("#238 #259", "YEL-MACRO-066 YEL-UI-027"),
            "rates": ("#238", "YEL-MACRO-008 YEL-MACRO-009 YEL-MACRO-033"),
            "world": ("#247", "YEL-MACRO-003"),
            "identifiers": ("#243", "YEL-UI-028 YEL-EQUITY-037"),
        }
        for name, (prs, ids) in suites.items():
            matches = [r for r in self.rows if f"tests/browser_online_{name}.py" in r["Tests"].split()]
            self.assertCountEqual([r["ID"] for r in matches], ids.split())
            for row in matches:
                self.assertTrue(set(prs.split()).issubset(row["OpenPRs"].split()))
                self.assertEqual(row["Implementation"], "Partial")
                if name == "labor":
                    self.assertIn("scripts/audits/test_online_labor.py", row["Tests"].split())
                    self.assertIn("tests/test_online_labor.mjs", row["Tests"].split())

    def test_saved_data_and_optional_imports(self):
        cases = {
            "register_selection": ("#238", "UI-029 QUANT-026 MACRO-061"),
            "site_directory": ("#240", "CORE-001 CORE-002 CORE-003"),
            "annual_factors_view": ("#242", "QUANT-024 TERMINAL-014 TERMINAL-016"),
            "trade_baseline": ("#247", "MACRO-048 MACRO-012"),
            "saved_universe": ("#252", "QUANT-022 QUANT-025 QUANT-023 QUANT-013"),
            "interest_timeline": ("#258", "EQUITY-034 EQUITY-038"),
        }
        for suite, (pr, keys) in cases.items():
            expected = {"YEL-" + key for key in keys.split()}
            actual = [r for r in self.rows if f"tests/browser_{suite}.py" in r["Tests"].split()]
            self.assertCountEqual([r["ID"] for r in actual], expected)
            for r in actual:
                self.assertIn(pr, r["OpenPRs"].split())
                if pr != "#238":
                    self.assertIn(f"tests/test_{suite}.cjs", r["Tests"].split())
                self.assertIn(r["Implementation"], {"Partial", "Open PR"})

    def test_country_comparisons_and_notices(self):
        cases = {
            "sensor_notice": ("#257", "ATLAS-058"),
            "published_cohort": ("#247", "MACRO-002 MACRO-004 MACRO-005 MACRO-006 MACRO-015 MACRO-018 MACRO-026"),
        }
        for suite, (pr, keys) in cases.items():
            actual = [r for r in self.rows if f"tests/browser_{suite}.py" in r["Tests"].split()]
            self.assertCountEqual([r["ID"] for r in actual], ["YEL-" + key for key in keys.split()])
            for r in actual:
                self.assertIn(pr, r["OpenPRs"].split())
                self.assertIn(f"tests/test_{suite}.cjs", r["Tests"].split())
                self.assertEqual(r["Implementation"], "Open PR" if r["ID"] == "YEL-MACRO-026" else "Partial")

    def test_weighted_average_comparison_preserves_share_index_evidence(self):
        row, = [r for r in self.rows if "tests/browser_eps_share_bridge.py" in r["Tests"].split()]
        self.assertEqual(row["ID"], "YEL-TERMINAL-027")
        self.assertEqual(row["Implementation"], "Partial")
        self.assertIn("#244", row["OpenPRs"].split())
        self.assertTrue({"tests/test_terminal_filing_links.cjs", "tests/test_eps_share_bridge.cjs",
                         "tests/test_sec_market_caps.py"}.issubset(row["Tests"].split()))

    def test_wdi_view_evidence(self):
        for fid, pr, check in (("YEL-MACRO-001", "#250", "atlas_sources"),
                               ("YEL-MACRO-002", "#241", "economic_series")):
            row = next(r for r in self.rows if r["ID"] == fid)
            self.assertEqual(row["Implementation"], "Partial")
            self.assertTrue({pr, "#247"}.issubset(row["OpenPRs"].split()))
            for test in ("world_views", check):
                self.assertIn(f"tests/browser_{test}.py", row["Tests"].split())

    def test_public_workflow_coverage_and_limits(self):
        cases = {
            "filed_comparison": ("#242", "TERMINAL-014 TERMINAL-015 TERMINAL-016 TERMINAL-022 TERMINAL-023 UI-008 UI-014"),
            "treasury_spread": ("#242", "DEALS-025"),
            "published_commands": ("#246", "UI-002 UI-003 UI-017 UI-020"),
            "world_updates": ("#247", "MACRO-003 MACRO-036"),
            "trade_balance": ("#247", "MACRO-001 MACRO-002 MACRO-012"),
            "public_filing_desk": ("#255", "TERMINAL-007 TERMINAL-029 EQUITY-018 INTEL-015"),
        }
        seen = set()
        for suite, (pr, ids) in cases.items():
            rows = [r for r in self.rows if f"tests/browser_{suite}.py" in r["Tests"].split()]
            self.assertCountEqual([r["ID"] for r in rows], ["YEL-"+key for key in ids.split()])
            for row in rows:
                fid = row["ID"]
                self.assertNotIn(fid, seen)
                seen.add(fid)
                self.assertIn(pr, row["OpenPRs"].split())
                self.assertEqual(row["Implementation"], "Open PR" if fid == "YEL-INTEL-015" else "Partial")
                if suite != "published_commands":
                    self.assertIn(f"tests/test_{suite}.cjs", row["Tests"].split())
                if fid in {"YEL-DEALS-025", "YEL-MACRO-036"}:
                    self.assertEqual(row["Gate"], "Provider review")
        self.assertEqual(len(seen), 21)
