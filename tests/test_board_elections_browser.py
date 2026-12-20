"""Check public board records, proxy votes and journal changes on desktop and mobile."""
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


class BoardElectionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_board(self):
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
            page.goto(origin+"#investments")
            page.wait_for_function("window.yelskyReportReady === true")
            issuer = page.locator("#investment-security")

            def select(ticker):
                issuer.select_option(value=issuer.locator("option", has_text=ticker).first.get_attribute("value"))

            select("AAPL")
            panel = page.locator("#proxy-review")
            summary = panel.locator("summary").first
            summary.focus()
            page.keyboard.press("Enter")
            source = panel.get_by_label("Board source")
            expect(source).to_have_value("archive")
            expect(panel.get_by_label("EDGAR proxy files")).to_be_hidden()
            expect(panel).to_contain_text("Wanda Austin")
            expect(panel.locator("tbody tr")).to_have_count(8)
            expect(panel.locator("a").last).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/320193/000114036126006577/0001140361-26-006577-index.htm")
            topic = panel.get_by_label("Board disclosures")
            topic.select_option(label="Executive compensation")
            expect(panel).to_contain_text("74,294,811")
            panel.get_by_label("Annual meeting").select_option(label="All meetings")
            expect(panel.locator("tbody tr")).to_have_count(16)
            panel.get_by_label("Filter board records").fill("Tim Cook")
            expect(panel.locator("tbody tr")).to_have_count(3)
            expect(panel).to_contain_text("63,209,845")
            panel.get_by_label("Filter board records").fill("")
            topic.select_option(label="Election and advisory votes")
            expect(panel).to_contain_text("91.40%")
            through = panel.get_by_label("Filed through")
            through.fill("2026-02-23")
            expect(panel).to_contain_text("Nominations only")
            expect(panel.locator("a")).to_have_count(2)
            expect(panel).not_to_contain_text("Elected")
            through.fill("2026-02-24")
            expect(panel).to_contain_text("Elected")
            through.fill("2024-01-10")
            expect(panel.locator("a")).to_have_count(0)
            through.fill("2024-01-11")
            expect(panel).to_contain_text("New nominee")
            source.select_option("local")
            expect(panel.get_by_label("EDGAR proxy files")).to_be_visible()
            expect(panel.locator("a")).to_have_count(0)
            source.select_option("archive")
            expect(panel.locator("a")).to_have_count(2)
            select("MSFT")
            expect(panel.locator("a")).to_have_count(0)
            expect(panel).not_to_contain_text("Wanda Austin")
            expect(panel).to_contain_text("No matching SEC board record")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
