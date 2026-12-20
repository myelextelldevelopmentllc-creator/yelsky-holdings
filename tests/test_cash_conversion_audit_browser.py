"""Compare annual cash bridges and remove stale SEC receipts on issuer and date changes."""
import re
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


class CashConversionAuditBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_cash_conversion(self):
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
        def fixture(route):
            response = route.fetch()
            packet = response.json()
            for year in packet["history"]:
                for receipt in year["evidence"].values():
                    receipt["accession"] = "0000320193-26-000001"
            route.fulfill(response=response, json=packet)

        page.route(origin + "*-financials/*.json", fixture)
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

            select("AAPL")
            page.locator('[data-terminal-tab="filing"]').click()
            box = page.locator("#issuer-accounts")
            box.locator(":scope > summary").click()
            box.get_by_label("Statement", exact=True).select_option("Cash conversion")
            expect(box).to_contain_text("Free cash flow · USD")
            expect(box).to_contain_text("Working capital · USD")
            expect(box.locator('input[type="file"]')).to_have_count(0)
            expect(box.locator("a").first).to_have_attribute("href", re.compile(r"^https://www\.sec\.gov/Archives/edgar/data/320193/"))
            peer = box.get_by_label("Compare issuer")
            peer.fill("MSFT")
            peer.press("Enter")
            expect(box).to_contain_text("MSFT · 0000789019")
            box.get_by_label("Filings before").fill("2000-01-01")
            expect(box.locator("table")).to_have_count(0)
            expect(box.locator("a")).to_have_count(0)
            box.get_by_label("Filings before").fill("2026-12-20")
            expect(box.locator("table").first).to_be_visible()
            select("MSFT")
            page.locator('[data-terminal-tab="filing"]').click()
            expect(box.locator('a[href*="/320193/"]')).to_have_count(0)
            expect(peer).to_have_value("")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
