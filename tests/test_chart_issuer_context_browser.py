"""No-network filing provenance and peer reset in a built SEC snapshot."""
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


class ChartIssuerContextBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_switching_issuer(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        from research.database import import_companyfacts, import_submissions
        from test_pipeline import meta
        # Public 10-Q cover observation. Other annual fixture values have no market-data role.
        accession = "0001193125-26-436133"
        sub = {"cik": "0000789019", "name": "Microsoft Corporation", "sic": "7372",
               "entityType": "operating", "tickers": ["MSFT"], "exchanges": ["Nasdaq"],
               "filings": {"recent": {"accessionNumber": [accession], "form": ["10-Q"],
                           "filingDate": ["2026-10-28"], "reportDate": ["2026-09-30"],
                           "primaryDocument": ["msft-20260930.htm"]}}}
        facts = {"cik": 789019, "facts": {"dei": {"EntityCommonStockSharesOutstanding": {
            "units": {"shares": [{"end": "2026-10-22", "val": 7426194552,
                                  "accn": accession, "form": "10-Q", "filed": "2026-10-28"}]}}}}}
        import_submissions(case.db, sub, meta(sub))
        import_companyfacts(case.db, facts, meta(facts))
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        from browser_financials import chart_accessions
        chart_accessions(case.db)
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-15", external_data=True)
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
            def switch(ticker):
                page.locator(".security-picker > summary").click()
                page.locator("#terminal-search").fill(ticker)
                page.locator("#terminal-search-results button").first.click()
                expect(page.locator("#terminal-selected")).to_contain_text(ticker)

            switch("MSFT")
            page.locator('[data-terminal-tab="filing"]').click()
            panel = page.locator("#terminal-filing")
            link = panel.get_by_role("link", name="Open share-count filing index")
            expect(link).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/"
                "000119312526436133/0001193125-26-436133-index.htm")
            expect(panel).to_contain_text("7,426,194,552")
            expect(panel).to_contain_text("2026-10-22 / 2026-10-28")
            expect(panel).to_contain_text("2026-10-28 / 2026-09-30")
            switch("AAPL")
            expect(panel.locator('a[href*="000119312526436133"]')).to_have_count(0)
            expect(panel).not_to_contain_text("7,426,194,552")
            page.locator('[data-terminal-tab="snapshot"]').click()
            page.get_by_role("button", name="Load financial history", exact=True).click()
            plot = page.locator("#terminal-chart")
            expect(plot.locator("svg").first).to_be_visible()
            peer = page.locator("#terminal-chart-peer")
            peer.select_option(index=1)
            switch("MSFT")
            expect(peer).to_have_value("")
            expect(plot.locator("svg")).to_have_count(0)
            expect(page.locator("#terminal-chart-status")).to_contain_text("Load history")
            page.locator('[data-terminal-tab="filing"]').click()
            expect(link).to_have_count(1)
            expect(panel).to_contain_text("7,426,194,552")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
