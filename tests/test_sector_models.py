import tempfile
import unittest
from pathlib import Path

from research.sector_models import build_workbook, calculate, model_spec


class SectorModelTests(unittest.TestCase):
    def test_residual_income_requires_equity_and_cost_exceeds_terminal_growth(self):
        spec = model_spec("bank_or_broker", {"equity": 100, "net_income": 12})
        self.assertEqual(spec["model_type"], "residual_income")
        facts = {"equity": 100}
        assumptions = {"roe": .12, "cost_of_equity": .10, "terminal_growth": .02,
                       "retention_rate": .65, "years": 5, "shares": 10}
        result = calculate("residual_income", facts, assumptions)
        self.assertGreater(result["equity_value"], 100)
        self.assertAlmostEqual(result["per_share"], result["equity_value"] / 10)
        with self.assertRaisesRegex(ValueError, "lower than cost_of_equity"):
            calculate("residual_income", facts, {**assumptions, "terminal_growth": .10})
        self.assertIn("reason", model_spec("insurer", {"equity": 100}))

    def test_reit_ffo_proxy_and_biotech_runway(self):
        spec = model_spec("reit", {"net_income": 100, "depreciation_amortization": 50},
                          {"net_income": 80, "depreciation_amortization": 20})
        self.assertEqual(spec["model_type"], "ffo_multiple")
        self.assertAlmostEqual(spec["defaults"]["ffo_growth"], .5)
        self.assertIn("reason", model_spec("reit", {
            "net_income": -100, "depreciation_amortization": 50,
        }))
        ffo = calculate("ffo_multiple", {"ffo_proxy": 150},
                        {"ffo_growth": .03, "exit_ffo_multiple": 15, "discount_rate": .1,
                         "years": 5, "shares": 10})
        self.assertGreater(ffo["projected_ffo"], ffo["base_ffo"])
        biotech = calculate("rnpv_runway", {},
                            {"annual_cash_burn": 20, "pipeline_rnpv": 50,
                             "cash": 100, "debt": 10, "shares": 10})
        self.assertEqual(biotech["cash_runway_years"], 5)
        self.assertEqual(biotech["equity_value"], 140)
        self.assertEqual(biotech["per_share"], 14)
        self.assertEqual(model_spec("pre_revenue_biotech", {
            "cash": 10, "operating_cash": None,
        })["defaults"]["annual_cash_burn"], 0)

    def test_utility_ddm_and_excel_formulas(self):
        spec = model_spec("utility", {})
        result = calculate("dividend_discount", {}, spec["defaults"])
        self.assertIsNone(result["per_share"])
        self.assertIn("rate base", " ".join(spec["warnings"]))
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bank.xlsx"
            built = build_workbook("BANK", "bank_or_broker", "2026-11-15", "2026-09-30",
                                  {"equity": 100, "net_income": 12}, {}, path)
            self.assertEqual(built["model_type"], "residual_income")
            from openpyxl import load_workbook
            wb = load_workbook(path)
            self.assertIn("Assumptions!$B$3", wb["Forecast"]["D2"].value)
            self.assertIn("Forecast!F2:F6", wb["Valuation"]["B3"].value)

    def test_all_sector_workbooks_generate(self):
        examples = [
            ("REIT", "reit", {"net_income": 100, "depreciation_amortization": 30}),
            ("BIO", "pre_revenue_biotech", {"cash": 100, "debt_current": 5,
                                             "debt_noncurrent": 10, "operating_cash": -20}),
            ("UTIL", "utility", {}),
            ("INS", "insurer", {"equity": 80, "net_income": 8}),
        ]
        with tempfile.TemporaryDirectory() as directory:
            for ticker, category, values in examples:
                path = Path(directory) / f"{ticker}.xlsx"
                result = build_workbook(ticker, category, "2026-11-15", "2026-09-30",
                                        values, {}, path)
                self.assertTrue(path.exists())
                self.assertEqual(result["ticker"], ticker)


if __name__ == "__main__":
    unittest.main()
