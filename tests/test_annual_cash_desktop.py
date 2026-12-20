"""Annual comparison replay using Microsoft FY2026 statement amounts in a local issuer fixture."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from research.database import import_companyfacts
from research.report import build_report
from research.screening import run_screens

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None

INDEX = "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def replay(root):
    from test_research import ResearchTests, meta
    harness = ResearchTests()
    harness.setUp()
    try:
        db = harness.db
        db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        # Both comparative columns are reproduced from the FY2026 filing. They
        # are not an earlier vintage of information available in July 2025.
        tags = {}
        for name, values, flow in (
            ("RevenueFromContractWithCustomerExcludingAssessedTax", (331839, 281724), True),
            ("OperatingIncomeLoss", (155237, 128528), True),
            ("GrossProfit", (225465, 193893), True),
            ("NetIncomeLoss", (133749, 101832), True),
            ("Assets", (758376, 619003), False),
            ("AssetsCurrent", (207710, 191131), False),
            ("LiabilitiesCurrent", (168825, 141218), False),
            ("NetCashProvidedByUsedInOperatingActivities", (182935, 136162), True),
            ("PaymentsToAcquirePropertyPlantAndEquipment", (115948, 64551), True),
        ):
            rows = []
            for year, amount in zip((2026, 2025), values):
                row = dict(end=f"{year}-06-30", filed="2026-07-29", accn="0001193125-26-323660",
                           form="10-K", val=amount*1000000)
                if flow:
                    row["start"] = f"{year-1}-07-01"
                rows.append(row)
            tags[name] = {"units": {"USD": rows}}
        facts = {"cik": 789019, "facts": {"us-gaap": tags}}
        import_companyfacts(db, facts, meta(facts, INDEX))
        run_screens(db, Path("config/screens.json"), "2026-11-17", root / "screens.csv")
        build_report(db, root / "index.html", "2026-11-17", external_data=True)
    finally:
        harness.tearDown()


class AnnualStatementDesk(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_annual_desktop(self):
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(temp)
            replay(root)
            handler = partial(Quiet, directory=temp)
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, origin, width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.set_default_timeout(20000)
        page.goto(origin+"#universe")
        panel = page.locator("#annual-diagnostics")
        panel.locator("summary").first.click()
        search = panel.get_by_label("Ticker or CIK")
        search.fill("MSFT")
        panel.get_by_label("SEC issuer").select_option(index=1)
        panel.get_by_text("Load annual facts").click()
        table = panel.locator("#annual-cash-checks")
        expect(table).to_be_visible(timeout=20000)
        for label, expected in (("Revenue","17.78869%"),("Free cash flow","66,987,000,000"),
                                ("Gross margin","67.94409"),("Working capital","38,885,000,000"),
                                ("Accruals / average assets","-7.14197")):
            expect(table.locator("tbody tr").filter(has_text=label)).to_contain_text(expected)
        expect(panel.locator("a").first).to_have_attribute("href", INDEX)
        select = panel.get_by_label("Fiscal year end")
        select.select_option(index=1)
        expect(table).to_contain_text("71,611,000,000")
        expect(table).not_to_contain_text("66,987,000,000")
        expect(table).to_contain_text("No adjacent year")
        search.fill("AAPL")
        expect(table).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        expect(select).to_be_disabled()
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertFalse(errors)
        print(width, "Annual cash and SEC report comparison passed", flush=True)
        page.close()
