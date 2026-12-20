"""No-network browser regression for annual analyst ranges and counts."""
import json
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from research.report import build_report

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class AnalystRangeBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_analyst_ranges_desktop_and_mobile(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        folder = case.path / "site"
        folder.mkdir()
        path = folder / "index.html"
        build_report(case.db, path, "2026-12-20")
        html = path.read_text(encoding="utf-8")
        raw = html.split("const report=", 1)[1].split(";\nconst $", 1)[0]
        data = json.loads(raw)
        issuer = data["rows"][0]
        issuer["fmp_research"] = {
            "analyst-estimates": {
                "status": "available",
                "retrieved_at_utc": "2026-12-19T12:00:00Z",
                "rows": [
                    {"symbol": issuer["ticker"], "date": "2027-12-31", "currency": "USD",
                     "values": {"revenueAvg": 100, "revenueLow": 80, "revenueHigh": 120,
                                "epsAvg": 2, "epsLow": 1, "epsHigh": 3,
                                "numAnalystsRevenue": 7, "numAnalystsEps": 5}},
                    {"symbol": issuer["ticker"], "date": "2028-12-31", "currency": "EUR",
                     "values": {"revenueAvg": 110, "revenueLow": 90, "revenueHigh": 130,
                                "epsAvg": 2.2, "epsLow": 1.5, "epsHigh": 3,
                                "numAnalystsRevenue": 8, "numAnalystsEps": 6}},
                    {"symbol": issuer["ticker"], "date": "2029-12-31", "currency": "USD",
                     "values": {"revenueAvg": 90, "revenueLow": 130, "revenueHigh": 100,
                                "epsAvg": 2, "epsLow": 1, "epsHigh": 3,
                                "numAnalystsRevenue": 7, "numAnalystsEps": 5}},
                ],
            }
        }
        path.write_text(html.replace("const report=" + raw, "const report=" +
                                     json.dumps(data).replace("<", "\\u003c"), 1),
                        encoding="utf-8")
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0),
                                     partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440, 390, 320):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/",
                                       width, issuer["ticker"])
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width, ticker):
        page = browser.new_page(viewport={"width": width, "height": 900},
                                service_workers="block")
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route:
                   route.continue_() if route.request.url.startswith(origin)
                   else route.abort())
        try:
            page.goto(origin + "#models")
            page.wait_for_function('window.yelskyReportReady === true')
            page.get_by_role("searchbox",
                             name="Find company for financial model").fill(ticker)
            page.get_by_role("button", name="Open model", exact=True).click()
            page.get_by_role("tab", name="Extended research", exact=True).click()
            review = page.locator("#analyst-range-review")
            expect(review).to_be_visible()
            expect(page.locator("#analyst-range-status")).to_contain_text(
                "retrieved 2026-12-19T12:00:00Z")
            expect(review).to_contain_text("80 – 100 – 120")
            expect(review).to_contain_text("1 – 2 – 3")
            expect(review).to_contain_text("7")
            expect(review.locator("tbody tr")).to_have_count(2)
            expect(page.locator("#valuation-studio")).not_to_contain_text("2029-12-31")
            expect(page.locator("#analyst-range-status")).to_contain_text("1 invalid")
            page.get_by_label("Analyst estimate year", exact=True).select_option("2028")
            expect(review).to_contain_text("90 – 110 – 130")
            expect(review.locator("tbody tr")).to_have_count(1)
            expect(review).not_to_contain_text("80 – 100 – 120")
            page.get_by_label("Analyst estimate currency", exact=True).select_option("USD")
            expect(review).to_contain_text("No estimates match this filter.")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
            assert not errors, errors
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
