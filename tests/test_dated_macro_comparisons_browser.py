"""Exercise published-series comparisons through local responses and controls."""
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


class DatedMacroComparisons(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_missing_periods_and_changed_selection(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17", external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
        errors, requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def intercept(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            if route.request.url != endpoint:
                return route.abort()
            requests.append(1)
            self.assertNotIn("authorization", route.request.headers)
            if len(requests) > 1:
                return route.fulfill(status=503, headers={"Access-Control-Allow-Origin": "*"})
            # Synthetic regression inputs with calendar gaps. No provider claims.
            return route.fulfill(headers={"Access-Control-Allow-Origin": "*"}, json={
                "checked": "2026-01-13T17:00:00Z",
                "series": {"gdp": [["2024Q3", 1], ["2025Q1", -1], ["2025Q2", 2]],
                           "CPI": [["2025-09", 100], ["2025-11", 101]],
                           "PPI": [["2025-11", 33], ["2025-11", 35]],
                           "unemployment": [["2026-01", 4]],
                           "payroll": [["2025-11", 9], ["2025-12", 0]]}})

        page.route("**/*", intercept)
        page.goto(origin + "#desk")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#official-series")
        card = panel.locator('[data-series="gdp"]')
        card.locator("summary").click()
        expect(card).to_contain_text("Quarterly change · 3 percentage points")
        card.get_by_label("Real GDP growth from").select_option("0")
        expect(card).to_contain_text("missing 2024Q4")
        card.get_by_label("Real GDP growth through").select_option("1")
        expect(card).to_contain_text("-2 percentage points")
        card.get_by_label("Real GDP growth from").select_option("1")
        expect(card).to_contain_text("Choose an earlier start period")
        prices = panel.locator('[data-series="CPI"]')
        prices.locator("summary").click()
        expect(prices).to_contain_text("1 index point · 1% unadjusted · missing 2025-10")
        expect(panel.locator('[data-series="PPI"], [data-series="unemployment"]')).to_have_count(0)
        jobs = panel.locator('[data-series="payroll"]')
        jobs.locator("summary").click()
        expect(jobs).to_contain_text("Monthly change · -9 thousand jobs")
        expect(jobs.locator("strong")).to_have_text("0")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertEqual(len(requests), 1)
        page.locator("#load-series").click()
        expect(panel).to_contain_text("Indicator refresh unavailable")
        expect(card).to_have_count(0)
        expect(panel).not_to_contain_text("missing 2025-10")
        self.assertFalse(errors, errors)
        page.close()
