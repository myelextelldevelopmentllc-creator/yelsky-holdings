"""Inspect risk-factor receipts by issuer and cutoff without importing a filing."""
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


class IssuerRiskReceiptsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_annual_risks(self):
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
            page.goto(origin+"#terminal")
            page.wait_for_function("window.yelskyReportReady === true")

            def select(ticker):
                picker = page.locator(".security-picker")
                if not picker.evaluate("el => el.open"):
                    picker.locator(":scope > summary").click()
                page.locator("#terminal-search").fill(ticker)
                hits = page.locator("#terminal-search-results")
                if not hits.evaluate("el => el.parentElement.open"):
                    hits.locator("xpath=..").locator("summary").click()
                hits.locator("button").first.click()
                expect(page.locator("#terminal-selected")).to_contain_text(ticker)
                page.locator('[data-terminal-tab="snapshot"]').click()

            select("MSFT")
            panel = page.locator("#issuer-risk-receipts")
            panel.locator("summary").click()
            expect(panel.locator("tbody tr")).to_have_count(4)
            panel.get_by_label("Risk topic").select_option("Components")
            expect(panel.locator("tbody tr")).to_have_count(2)
            expect(panel.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm")
            before = panel.get_by_label("Risk filings before")
            before.fill("2026-07-29")
            expect(panel.locator("tbody tr")).to_have_count(1)
            expect(panel.locator('a[href*="000119312526323660"]')).to_have_count(0)
            select("AAPL")
            panel.locator("summary").click()
            expect(panel.locator('a[href*="/789019/"]')).to_have_count(0)
            expect(before).to_have_value("2026-12-20")
            panel.get_by_label("Risk topic").select_option("Infrastructure")
            expect(panel.locator("tbody tr")).to_have_count(1)
            before.fill("2026-11-03")
            expect(panel.locator("a")).to_have_count(0)
            printer = panel.get_by_text("Print risk brief / PDF")
            expect(printer).to_be_disabled()
            before.fill("2026-11-04")
            expect(printer).to_be_enabled()
            expect(panel).to_contain_text("third-party cloud")
            page.evaluate("window.open = () => null")
            printer.click()
            expect(panel).to_contain_text("Print window blocked")
            before.fill("2099-12-01")
            expect(panel.locator("table")).to_have_count(0)
            expect(printer).to_be_disabled()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
