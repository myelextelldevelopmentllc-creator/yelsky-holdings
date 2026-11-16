"""Validate the actual browser-generated XLSX rather than just its ZIP header."""
import subprocess
import tempfile
import unittest
from pathlib import Path


class ValuationExportTests(unittest.TestCase):
    def test_browser_xlsx_opens_with_typed_cells_and_sources(self):
        from openpyxl import load_workbook
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "model.xlsx"
            subprocess.run(["node", "tests/test_valuation_js.cjs", str(path)], cwd=root, check=True)
            workbook = load_workbook(path)
            self.assertEqual(len(workbook.sheetnames), 9)
            priced = load_workbook(str(path) + ".quoted.xlsx")
            self.assertEqual(priced["Market price"]["B7"].value, 123.45)
            self.assertEqual(priced["Market price"]["B8"].value, "2026-11-13")
            self.assertIn("Time-period projections", workbook.sheetnames)
            self.assertEqual(workbook["DCF forecast"]["B7"].data_type, "n")
            self.assertAlmostEqual(workbook["DCF forecast"]["B7"].value, .00105)
            self.assertEqual(workbook["Assumptions"]["B7"].number_format, "0.0%")
            self.assertIn("DEMO <&>", workbook["Income statement"]["A1"].value)
            self.assertIsNone(workbook["Valuation bridge"]["B12"].value)
            self.assertTrue(any("sec.gov/Archives" in str(cell.value)
                                for row in workbook["Sources and notes"] for cell in row))
