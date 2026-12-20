"""Check segmented results in the public SEC filing view at six viewport widths."""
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


class SegmentResultsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_segment_recast(self):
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
            page.goto(origin+"#models")
            page.wait_for_function("window.yelskyReportReady === true")
            search = page.get_by_role("searchbox", name="Find company for financial model")
            desk = page.locator("#public-filing-desk")
            block = desk.locator("#reported-segment-results")

            def select(ticker):
                search.fill(ticker)
                page.get_by_role("button", name="Open model", exact=True).click()
                page.get_by_role("tab", name="Extended research").click()
                expect(desk).to_contain_text(ticker + " · SEC snapshot")
                block.locator("summary").first.click()

            select("MSFT")
            expect(block).to_contain_text("Agents and Infra")
            expect(block).to_contain_text("61,672")
            expect(block).to_contain_text("49,459")
            block.get_by_text("Original three-segment presentation", exact=False).click()
            expect(block).to_contain_text("33,020")
            expect(block.locator("a").last).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312525256321/0001193125-25-256321-index.htm")
            cutoff = desk.get_by_label("Filed before", exact=True)
            cutoff.fill("2026-10-28")
            block.locator("summary").first.click()
            expect(block).not_to_contain_text("Agents and Infra")
            expect(block).to_contain_text("Intelligent Cloud")
            expect(block.locator('a[href*="000119312526436133"]')).to_have_count(0)
            cutoff.fill("2026-10-29")
            block.locator("summary").first.click()
            expect(block).to_contain_text("Agents and Infra")
            select("AAPL")
            expect(block).to_contain_text("86,008")
            expect(block).to_contain_text("-54,405")
            expect(block).to_contain_text("167,746")
            expect(block.locator('a[href*="/789019/"]')).to_have_count(0)
            block.get_by_label("Segment filing").select_option("0000320193-25-000079")
            block.get_by_label("Comparison periods").select_option("1")
            expect(block).to_contain_text("162,560")
            expect(block).to_contain_text("53 weeks")
            cutoff.fill("2025-10-31")
            expect(block).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
