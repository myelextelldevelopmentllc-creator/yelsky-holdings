"""Check the annual DuPont bridge, references and removal of prior dates in a built report."""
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


class ReturnDriverAttributionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_return_driver_attribution(self):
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
            def fixture(route):
                response = route.fetch()
                packet = response.json()
                packet["history"] = []
                for year in [2024, 2025, 2026]:
                    values = {"net_income": year - 2012, "revenue": 100, "assets": 90, "equity": 50}
                    tags = ["NetIncomeLoss", "Revenues", "Assets", "StockholdersEquity"]
                    evidence = {
                        key: {"filed": f"{year}-11-01", "tag": tag, "accession": f"0000320193-{year % 100}-000001"}
                        for key, tag in zip(values, tags)
                    }
                    packet["history"].append({"period_end": f"{year}-09-30", "values": values, "evidence": evidence})
                route.fulfill(response=response, json=packet)

            page.route(origin + "*-financials/*.json", fixture)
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
            accounts = page.locator("#issuer-accounts")
            accounts.locator(":scope > summary").click()
            accounts.get_by_label("Statement", exact=True).select_option("ROE drivers")
            accounts.get_by_text("Attribute the change in ROE", exact=True).click()
            line = accounts.locator("tr").filter(has_text="Reconciled")
            expect(line).to_have_count(1)
            expect(line.locator("td")).to_have_text(
                ["2025-09-30", "2026-09-30", "+2", "0", "0", "+2", "Reconciled"]
            )
            expect(accounts.locator("a")).to_have_count(12)
            accounts.get_by_label("Filings before").fill("2026-11-01")
            expect(line).to_have_count(0)
            expect(accounts.locator('a[href*="000032019326000001"]')).to_have_count(0)
            accounts.get_by_label("Filings before").fill("2024-11-01")
            expect(accounts.locator("a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
