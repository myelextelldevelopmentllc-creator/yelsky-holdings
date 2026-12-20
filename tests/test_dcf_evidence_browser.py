"""SEC statement replay and independent DCF calculations. All forecasts are illustrative."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from openpyxl import load_workbook
from research.database import import_companyfacts, import_submissions
from research.report import build_report
from research.screening import run_screens

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None

# FY2026 Microsoft 10-K. Values below are manually transcribed in USD millions.
ACCESSION = "0001193125-26-323660"
INDEX = "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/" + ACCESSION + "-index.htm"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def build_site(root):
    from test_research import ResearchTests, meta
    harness = ResearchTests()
    harness.setUp()
    try:
        db = harness.db
        db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        # The underlying test directory has a Microsoft ticker but no SIC.
        # Supply the classification from the SEC index through the normal importer.
        issuer = {"cik": 789019, "name": "Microsoft Corporation", "sic": "7372"}
        import_submissions(db, issuer, meta(issuer, INDEX))
        tags = {}
        for name, amount in (
            ("RevenueFromContractWithCustomerExcludingAssessedTax", 331839),
            ("OperatingIncomeLoss", 155237),
            ("NetCashProvidedByUsedInOperatingActivities", 182935),
            ("PaymentsToAcquirePropertyPlantAndEquipment", 115948),
        ):
            fact = dict(start="2025-07-01", end="2026-06-30", filed="2026-07-29",
                        form="10-K", accn=ACCESSION, val=amount * 1_000_000)
            tags[name] = {"units": {"USD": [fact]}}
        data = {"cik": 789019, "facts": {"us-gaap": tags}}
        import_companyfacts(db, data, meta(data, INDEX))
        run_screens(db, Path("config/screens.json"), "2026-11-17", root / "screens.csv")
        build_report(db, root / "index.html", "2026-11-17", external_data=True)
    finally:
        harness.tearDown()


def enterprise_value(rate, terminal_growth):
    # NOPAT 15% of sales, D&A 3%, capex 4%, NWC 10% of incremental sales.
    # At 5% growth, annual FCFF = (.14 * 1.05 - .1 * .05) * prior sales.
    annual = [331839 * .142 * 1.05**year / (1 + rate)**(year + 1) for year in range(5)]
    return sum(annual) + annual[-1] * (1 + terminal_growth) / (rate - terminal_growth)


class DcfEvidenceBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_to_sensitivity_workbook(self):
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            build_site(Path(temp))
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=temp)) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            page = browser.new_page(viewport={"width": width, "height": 960},
                                                    service_workers="block")
                            try:
                                self.check_model(page, origin, width)
                            finally:
                                page.close()
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check_model(self, page, origin, width):
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.set_default_timeout(10000)
        page.goto(origin + "#models")
        studio = page.locator("#valuation-studio")
        panel = studio.locator("#financial-model-panel")
        studio.get_by_label("Find company for financial model", exact=True).fill("MSFT")
        studio.get_by_role("button", name="Open model", exact=True).first.click()
        expect(panel).to_contain_text("331,839.0")

        def tab(name):
            studio.get_by_role("tab", name=name, exact=True).click()

        def set_input(label, value):
            panel.get_by_label(label, exact=True).fill(str(value))

        def export():
            with page.expect_download() as save:
                studio.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
            return load_workbook(BytesIO(save.value.path().read_bytes()))

        tab("Assumptions & forecast")
        expect(panel).to_contain_text("Scenario assumptions")
        panel.get_by_label("Cash-flow method").select_option("bridge")
        for label, value in (
            ("Revenue growth (%)", 5), ("Operating margin (%)", 20), ("Tax rate on EBIT (%)", 25),
            ("Discount rate / WACC (%)", 10), ("Terminal growth (%)", 2), ("Forecast years", 5),
            ("D&A / revenue (%)", 3), ("Capex / revenue (%)", 4),
            ("Incremental NWC / revenue change (%)", 10),
            ("Net debt / (cash), USD millions", ""), ("Verified diluted shares, millions", ""),
        ):
            set_input(label, value)
        tab("Valuation & sensitivity")
        grid = panel.get_by_role("table", name="Sensitivity", exact=True)
        expect(grid).to_be_visible()
        expect(panel).to_contain_text("Complete the per-share bridge")
        book = export()
        sheet = book["Sensitivity"]
        self.assertAlmostEqual(book["DCF forecast"]["B7"].value, 331839 * 1.05, places=6)
        self.assertIsNone(book["Valuation bridge"]["B12"].value)
        self.assertIsNone(book["Valuation bridge"]["B14"].value)
        receipt = next(row for row in book["Sources and notes"].values if row[0] == "revenue")
        self.assertEqual(receipt[1:5], ("2026-06-30", "RevenueFromContractWithCustomerExcludingAssessedTax",
                                       "2026-07-29", ACCESSION))
        self.assertIn(receipt[5], (INDEX, INDEX + "l"))
        cells = grid.locator("tr").evaluate_all("rows => rows.map(r => [...r.cells].map(c => c.innerText))")
        self.assertEqual(len(cells), 6)
        for i in range(5):
            rate = (8 + i) / 100
            self.assertEqual(cells[i+1][0], f"{rate:.1%}")
            self.assertAlmostEqual(sheet.cell(7 + i, 1).value, rate)
            for j in range(5):
                growth = (2 + j) / 200
                self.assertEqual(cells[0][j+1], f"{growth:.1%}")
                self.assertAlmostEqual(sheet.cell(6, 2 + j).value, growth)
                expected = enterprise_value(rate, growth)
                self.assertAlmostEqual(sheet.cell(7 + i, 2 + j).value, expected, places=6)
                self.assertAlmostEqual(float(cells[i+1][j+1].replace(",", "")), expected, delta=.051)
        self.assertAlmostEqual(book["Valuation bridge"]["B10"].value, enterprise_value(.10, .02), places=6)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        book.close()

        tab("Assumptions & forecast")
        set_input("Discount rate / WACC (%)", 5)
        set_input("Net debt / (cash), USD millions", 0)
        set_input("Verified diluted shares, millions", 100)
        tab("Valuation & sensitivity")
        expect(grid.locator("tbody tr").first.locator("td").last).to_have_text("—")
        changed = export()
        self.assertIsNone(changed["Sensitivity"]["F7"].value)
        self.assertAlmostEqual(changed["Sensitivity"]["E7"].value, enterprise_value(.03, .025), places=5)
        self.assertAlmostEqual(changed["Valuation bridge"]["B14"].value, enterprise_value(.05, .02) / 100, places=6)
        changed.close()

        tab("Assumptions & forecast")
        set_input("Discount rate / WACC (%)", 3)
        set_input("Terminal growth (%)", 0)
        tab("Valuation & sensitivity")
        first = grid.locator("tbody tr").first.locator("td")
        expected = enterprise_value(.01, 0)
        self.assertAlmostEqual(float(first.nth(3).inner_text().replace(",", "")), expected, delta=.051)
        expect(first.last).to_have_text("—")
        floor_book = export()
        self.assertAlmostEqual(floor_book["Sensitivity"]["D7"].value, expected, places=5)
        self.assertIsNone(floor_book["Sensitivity"]["F7"].value)
        floor_book.close()

        tab("Assumptions & forecast")
        set_input("Discount rate / WACC (%)", 2)
        set_input("Terminal growth (%)", 2)
        tab("Valuation & sensitivity")
        expect(grid).to_have_count(0)
        expect(panel).to_contain_text("discount rate above terminal growth")
        tab("Assumptions & forecast")
        set_input("Discount rate / WACC (%)", 10)
        set_input("Capex / revenue (%)", "")
        expect(panel).to_contain_text("Complete the D&A")
        set_input("Capex / revenue (%)", 4)
        tab("Valuation & sensitivity")
        expect(grid.locator("tbody tr").nth(2).locator("td").nth(3)).to_have_text(cells[3][3])
        self.assertFalse(errors, errors)
        print(width, "SEC DCF bridge, sensitivity grid and Excel boundary checks passed", flush=True)
