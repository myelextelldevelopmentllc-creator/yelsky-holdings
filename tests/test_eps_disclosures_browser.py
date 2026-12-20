"""Exercise the SEC monitor and EPS notes using source figures at six widths."""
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


class EPSDisclosureBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_eps(self):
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
            page.goto(origin+"/")
            page.wait_for_function("window.yelskyReportReady === true")
            def choose(ticker):
                page.locator("#monitor-search").fill(ticker)
                page.locator("#monitor-body button").first.click()
                block = page.locator("#eps-disclosures")
                block.locator("summary").first.click()
                return block

            block = choose("MSFT")
            expect(block).to_contain_text("weighted-average shares in millions")
            expect(block.locator("tbody tr").first).to_contain_text("7,446")
            expect(block.locator("tbody tr").first).to_contain_text("3,134")
            expect(block.locator("a").last).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm")
            cutoff = block.get_by_label("Notes filed through")
            cutoff.fill("2026-10-27")
            expect(block.locator("a").last).to_contain_text("0001193125-25-256321")
            expect(block).not_to_contain_text("7,446")
            cutoff.fill("2026-10-28")
            expect(block).to_contain_text("7,446")
            cutoff.fill("2024-10-29")
            expect(block.locator("a")).to_have_count(0)
            expect(block.locator("select")).to_be_disabled()
            page.locator(".security-picker > summary").click()
            page.locator("#terminal-search").fill("AAPL")
            matches = page.locator("#terminal-search-results")
            if not matches.is_visible():
                page.locator("#view-terminal details:has(> #terminal-search-results) > summary").click()
            matches.locator("button").first.click()
            expect(block.locator("details").first).to_have_js_property("open", False)
            block.locator("summary").first.click()
            expect(block).to_contain_text("weighted-average shares in thousands")
            expect(block.locator('a[href*="/789019/"]')).to_have_count(0)
            expect(block.locator("tbody tr").first).to_contain_text("14,714,676")
            block.locator("summary").last.click()
            expect(block).to_contain_text("143,962")
            expect(block).to_contain_text("10,523")
            block.locator("select").select_option("2025-12-27")
            expect(block).to_contain_text("14,810,356")
            expect(block).not_to_contain_text("10,523")
            block.get_by_label("Notes filed through").fill("")
            expect(block.locator("a")).to_have_count(0)
            expect(block).to_contain_text("Choose a date")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
