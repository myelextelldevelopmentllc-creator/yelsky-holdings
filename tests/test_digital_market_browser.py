"""Issuer digital evidence with a separate provider-owned board."""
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


class DigitalMarketBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_filings_and_market_route(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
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
            panel = page.locator("#digital-market-dashboard")
            panel.locator("summary").click()
            expect(panel.locator("tbody tr")).to_have_count(3)
            expect(panel).to_contain_text("historical, not live")
            expect(panel.locator("tbody tr").first).to_contain_text("847,666")
            expect(panel.locator("tbody tr").first).to_contain_text("+6,878,971,000")
            panel.get_by_role("button", name="2026-06-30").click()
            expect(panel.get_by_text("SEC digital asset table", exact=False)).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1050446/000105044626000044/R26.htm")
            panel.get_by_label("Order issuer observations").select_option("oldest")
            expect(panel.locator("tbody tr").first).to_contain_text("762,099")
            day = panel.get_by_label("BTC filings through")
            day.fill("2026-08-02")
            expect(panel.locator("tbody tr")).to_have_count(1)
            expect(panel.locator("a[href*='R26.htm']")).to_have_count(0)
            day.fill("2026-05-05")
            expect(panel.locator("table, a[href*='sec.gov']")).to_have_count(0)
            expect(panel.get_by_role("status")).to_contain_text("No eligible")
            panel.get_by_role("button", name="Open TradingView crypto screener").click()
            board = page.locator("#market-board")
            expect(board.locator("[data-market=crypto]")).to_have_attribute("aria-pressed", "true")
            expect(board.locator("iframe")).to_have_count(1)
            self.assertIn("view=crypto", board.locator("iframe").get_attribute("src"))
            board.locator("summary").click()
            expect(board.locator("iframe")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
