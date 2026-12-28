"""Offline audit of the published Macro format, with synthetic data only."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


CPI = "FP.CPI.TOTL.ZG"
GDP = "NY.GDP.MKTP.KD.ZG"


def page(code, observations, updated="2025-12-16"):
    rows = [{"countryiso3code": iso, "country": {"value": iso}, "indicator": {"id": code},
             "date": year, "value": value} for iso, year, value in observations]
    return [{"sourceid": "2", "page": 1, "pages": 1, "total": len(rows), "lastupdated": updated}, rows]


class CoverageAudit(unittest.TestCase):
    def setUp(self):
        self.pages = [
            page(CPI, [("USA", "2024", 0), ("XKX", "2024", None), ("WLD", "2024", 1)]),
            page(GDP, [("XKX", "2023", -1.5), ("CAN", "2024", None), ("HIC", "2024", 2)],
                 updated="2025-06-10"),
        ]

    def run_cli(self, *args, series=None, raw=None):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "world-indicators.json"
            path.write_text(json.dumps(self.pages) if raw is None else raw)
            cmd = [sys.executable, "-m", "scripts.audit_macro_coverage", str(path),
                   "--as-of", "2025-12-25", *args]
            if series is not None:
                receipt = path.with_name("series.json")
                receipt.write_text(json.dumps(series))
                cmd += ["--series", str(receipt)]
            return subprocess.run(cmd, capture_output=True, text=True, cwd=Path(__file__).resolve().parents[1])

    def report(self, *args, **kwargs):
        result = self.run_cli(*args, **kwargs)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_count_null_absence_and_zero_over_ten_complete_years_and_all_expected_series(self):
        data = self.report("--detail")
        self.assertEqual(data["excluded_codes"], ["HIC", "WLD"])
        self.assertIn("GBR", data["directory_without_records"])
        self.assertNotIn("WLD", data["directory_without_records"])
        self.assertNotIn("CAN", data["directory_without_records"])
        self.assertEqual(data["economies_with_records"], 3)
        self.assertEqual(data["economies_with_values"], 2)
        self.assertEqual(data["counts"], {"reported": 2, "unreported": 2, "absent": 296})
        self.assertEqual(data["indicators"][CPI]["by_year"]["2024"],
                         {"reported": 1, "unreported": 1, "absent": 1})
        self.assertEqual(data["indicators"][GDP]["counts"]["reported"], 1)
        self.assertEqual(data["indicators"]["SP.POP.TOTL"]["counts"]["absent"], 30)
        self.assertEqual(data["cells"]["USA"][CPI]["2024"], "reported")
        self.assertEqual(data["cells"]["XKX"][CPI]["2024"], "unreported")
        self.assertEqual(data["cells"]["CAN"][CPI]["2024"], "absent")
        self.assertEqual(data["cells"]["CAN"][GDP]["2015"], "absent")
        self.assertNotIn("2025", data["cells"]["USA"][CPI])

    def test_complete_economies_require_each_year_and_series_including_absent_pages(self):
        codes = ("TX.VAL.MRCH.CD.WT", "TM.VAL.MRCH.CD.WT", "NY.GDP.MKTP.CD", GDP,
                 "NY.GDP.PCAP.CD", CPI, "SL.UEM.TOTL.ZS", "SP.POP.TOTL",
                 "NE.TRD.GNFS.ZS", "BN.CAB.XOKA.GD.ZS")
        rows = [("USA", str(year), 1) for year in range(2015, 2025)] + [("CAN", "2024", 1)]
        self.pages = [page(code, rows) for code in codes]
        result = self.report()
        self.assertEqual(result.get("complete_economies"), 1)
        self.assertEqual(result["complete_by_year"]["2024"], 2)
        self.assertEqual(result["complete_by_year"]["2023"], 1)
        self.pages.pop()
        self.assertEqual(self.report()["complete_by_year"]["2024"], 0)

    def test_each_dataset_edition_has_its_own_age_and_no_original_release_claim(self):
        data = self.report()
        self.assertNotIn("cells", data)
        self.assertFalse(data["original_releases_known"])
        self.assertTrue(data["indicators"][GDP]["older_than_90_days"])
        self.assertFalse(data["indicators"][CPI]["older_than_90_days"])
        self.assertIsNone(data["indicators"]["SP.POP.TOTL"]["older_than_90_days"])
        self.assertEqual(data["indicators"][GDP]["updated"], "2025-06-10")

    def test_reject_invalid_pages_instead_of_counting_or_silently_overwriting_them(self):
        meta, rows = self.pages[0]
        for pages in ([self.pages[0]] * 2, [[dict(meta, total=4), rows + rows[:1]]],
                      [[dict(meta, pages=2), rows]], [[dict(meta, total=8), rows]],
                      [[dict(meta, sourceid="57"), rows]], [[dict(meta, lastupdated="2025-12-26"), rows]],
                      *([[meta, [dict(rows[0], **fields), *rows[1:]]]] for fields in [
                          dict(date="2025"), dict(date="2014"), dict(value=True), dict(countryiso3code="US"),
                          dict(indicator={"id": GDP})])):
            with self.subTest(pages=pages):
                result = self.run_cli(raw=json.dumps(pages))
                self.assertEqual(result.returncode, 2)
                self.assertEqual(result.stdout, "")
        duplicate = json.dumps(self.pages).replace('"value": 0', '"value": 2, "value": 0')
        self.assertEqual(self.run_cli(raw=duplicate).returncode, 2)

    def test_numeric_underflow_must_not_create_a_reported_zero(self):
        raw = json.dumps(self.pages).replace('"value": 0', '"value": 1e-1000')
        self.assertEqual(self.run_cli(raw=raw).returncode, 2)

    def test_receipt_summarizes_series_periods_without_values_or_diagnostics(self):
        receipt = {"checked": "2025-12-22T16:01:00Z", "series": {"CPI": [["2025-10", 181.875],
                                                                      ["2025-11", 182.875]]}}
        result = self.report(series=receipt)
        metrics = result["receipt"]["series"]
        self.assertEqual(metrics["CPI"]["periods"], ["2025-10", "2025-11"])
        self.assertEqual(metrics["CPI"]["provider"], "BLS")
        self.assertEqual(metrics["gdp"]["periods"], [])
        self.assertEqual(result["receipt"]["age_days"], 3)
        self.assertNotIn("181.875", json.dumps(result))
        private = dict(receipt, sources={"private": "configuration"})
        invalid = self.run_cli(series=private)
        self.assertEqual(invalid.returncode, 2)
        self.assertNotIn("configuration", invalid.stdout + invalid.stderr)

    def test_receipt_rejects_unknown_metrics_incomplete_month_or_future_check(self):
        for checked, metric, period in [("2025-12-26T00:00:00Z", "CPI", "2025-11"),
                                        ("2025-12-01T00:00:00Z", "CPI", "2025-12"),
                                        ("2025-12-01T00:00:00Z", "private", "2025-11")]:
            with self.subTest(checked=checked, metric=metric):
                receipt = {"checked": checked, "series": {metric: [[period, 1]]}}
                self.assertEqual(self.run_cli(series=receipt).returncode, 2)

    def test_bind_public_aliases_to_native_codes_and_keep_release_availability_separate(self):
        receipt = {"checked": "2025-12-22T16:01:00Z",
                   "series": {"t2y": [["2025-12-19", 1.23]], "gdp": [["2025Q3", 3.1]]}}
        metrics = self.report(series=receipt)["receipt"]["series"]
        self.assertEqual(metrics["t2y"]["source_id"], "DGS2")
        self.assertEqual(metrics["gdp"]["source_id"], "NIPA:T10101:1:Q")
        self.assertEqual(metrics["CPI"]["source_id"], "CUUR0000SA0")
        self.assertEqual(metrics["population"]["source_id"], "B01003_001E")
        self.assertEqual(metrics["quitsRate"]["source_id"], "JTS000000000000000QUR")
        self.assertIsNone(metrics["gdp"]["published"])
        self.assertIsNone(metrics["population"]["published"])

    def test_exclude_a_pre_release_census_estimate_even_for_its_correct_year(self):
        receipt = {"checked": "2025-12-22T16:01:00Z", "series": {"population": [["2024", 100]]}}
        self.assertEqual(self.run_cli(series=receipt).returncode, 2)
