"""Compare same-term original Treasury releases and check duration under a shift."""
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


class TreasuryRiskBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_auction_risk(self):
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
            page.locator("#debt-directory > summary").click()
            panel = page.locator("#treasury-auction-results")
            panel.locator("summary").click()
            panel.get_by_label("Original term").select_option("10")
            panel.get_by_label("Series or date").fill("C-2036")
            expect(panel).to_contain_text("29.1")
            expect(panel).to_contain_text("B-2036")
            expect(panel).to_contain_text("8.018158")
            expect(panel).to_contain_text("76.702436")
            panel.get_by_label("Auction shift").fill("100")
            expect(panel).to_contain_text("0.012816")
            expect(panel).to_contain_text("91.665850")
            expect(panel).to_contain_text("8.018158")
            panel.get_by_label("Series or date").fill("")
            panel.get_by_role("button", name="2026-02-11").click()
            expect(panel.get_by_role("button", name="2026-02-11")).to_be_focused()
            expect(panel).not_to_contain_text("Earlier series")
            expect(panel).to_contain_text("8.114984")
            panel.get_by_label("Results through").fill("2026-02-09")
            expect(panel.locator("table")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
