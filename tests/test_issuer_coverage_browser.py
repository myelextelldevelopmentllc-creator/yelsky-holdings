"""Monitor heatmaps with a sourced annual SEC fact and archived H.10 data."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import unittest

from research.report import build_report

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class IssuerCoverageBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_and_currency_heatmaps(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        from research.database import import_companyfacts
        from test_pipeline import meta
        # Microsoft FY 2026 income statement, total revenue in USD millions.
        url = ("https://www.sec.gov/Archives/edgar/data/789019/"
               "000119312526323660/msft-20260630.htm")
        receipt = {"start": "2025-07-01", "end": "2026-06-30", "val": 331839000000,
                   "form": "10-K", "filed": "2026-07-29", "accn": "0001193125-26-323660"}
        tags = {"RevenueFromContractWithCustomerExcludingAssessedTax": {"units": {"USD": [receipt]}}}
        facts = {"cik": 789019, "entityName": "MICROSOFT CORP", "facts": {"us-gaap": tags}}
        import_companyfacts(case.db, facts, meta(facts, url))
        case.db.execute("UPDATE issuers SET sic='7372' WHERE cik='0000789019'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()


    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(10000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(origin) else route.abort())
        try:
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#issuer-coverage-heatmap")
            expect(panel).to_have_count(1)
            panel.locator("summary").click()
            prefix = panel.get_by_role("searchbox", name="SIC prefix")
            prefix.fill("9999")
            expect(panel.get_by_role("button", name="Inspect SIC 7372", exact=False)).to_have_count(0)
            prefix.clear()
            expect(panel.get_by_role("button", name="Inspect SIC 7372", exact=False)).to_have_count(1)
            prefix.fill("7372")
            panel.get_by_role("button", name="Inspect SIC 7372", exact=False).click()
            expect(panel).to_contain_text("2026-06-30")
            expect(panel.get_by_role("link", name="0001193125-26-323660")).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm")
            date = panel.get_by_label("Heatmap cutoff")
            date.fill("2026-07-29")
            expect(panel.locator("a, table")).to_have_count(0)
            date.fill("2026-07-30")
            expect(panel.get_by_role("button", name="Inspect SIC 7372 · 1–89 days", exact=False)).to_have_count(1)
            date.fill("2026-12-20")
            panel.get_by_label("Heatmap measure").select_option("fx")
            expect(panel.get_by_role("status")).to_contain_text("56 of 56 pairs observed")
            expect(panel.get_by_role("button", name="Inspect USD per EUR", exact=False)).to_have_text("−0.14%")
            expect(panel.get_by_role("button", name="Inspect EUR per USD", exact=False)).to_have_text("+0.14%")
            expect(panel.get_by_role("button", name="Inspect AUD per USD", exact=False)).to_have_text("0.00%")
            panel.get_by_role("button", name="Inspect USD per EUR", exact=False).click()
            expect(panel).to_contain_text("1.0805")
            expect(panel).to_contain_text("1.079")
            expect(panel.locator("a").first).to_have_attribute(
                "href", "https://www.federalreserve.gov/releases/h10/20261214/")
            panel.get_by_label("Start observation").select_option("2026-11-26")
            expect(panel.get_by_role("status")).to_contain_text("0 of 56 pairs observed")
            expect(panel.get_by_role("cell", name="ND", exact=True)).to_have_count(56)
            expect(panel).not_to_contain_text("1.0805")
            date.fill("2026-09-20")
            expect(panel.locator("a, table")).to_have_count(0)
            date.fill("2026-12-20")
            panel.get_by_label("Currency group").select_option("Europe")
            expect(panel.get_by_role("status")).to_contain_text("42 of 42 pairs observed")
            panel.get_by_label("Heatmap measure").select_option("issuer")
            panel.get_by_role("button", name="Inspect SIC 7372", exact=False).click()
            panel.get_by_role("button", name="Open Microsoft", exact=False).click()
            page.wait_for_function("location.hash === '#terminal'")
            expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
