"""Exercise local confirmation evidence without sending journal data."""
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


class CashHistoryBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_decision_cash(self):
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
        errors, leaks = [], []
        page.on("request", lambda req: leaks.append(req.url) if "Private-" in req.url + (req.post_data or "") else None)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(10000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(origin) else route.abort())
        try:
            page.goto(origin+"#investments")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#investment-book")
            panel.wait_for()
            key = page.locator("#investment-security option").evaluate_all(
                "opts=>opts.map(o=>o.value).find(key=>key.split(':').length===3)")
            cik, exchange, ticker = key.split(":")
            record = dict(id="aa55bbaa", key=key, cik=cik, exchange=exchange, ticker=ticker, choice="invest",
                          created_at_utc="2018-10-01T00:00:00.000Z", review_date="2018-11-01", cutoff="2018-10-01",
                          fills=[dict(executed_at_utc="2018-10-02T00:00:00.000Z", reference="Private-buy",
                                      quantity=2, price=50, fee=1)],
                          sales=[dict(executed_at_utc="2018-10-03T00:00:00.000Z", reference="Private-sale",
                                      quantity=1, price=65, fee=2)])
            save = "r=>localStorage.setItem('yelsky.investment.'+r.id,JSON.stringify(r))"
            page.evaluate(save, record)
            refresh = panel.get_by_role("button", name="Refresh journal")
            refresh.click()
            path = panel.locator("#investment-cash-path")
            path.locator("summary").click()
            expect(path.locator("tbody tr")).to_have_count(2)
            expect(path).to_contain_text("net cash change -38.00")
            expect(path).to_contain_text("realized P/L 12.50 USD")
            path.get_by_label("Executed through UTC").fill("2018-10-02")
            expect(path.locator("tbody tr")).to_have_count(1)
            expect(path).to_contain_text("net cash change -101.00")
            path.get_by_role("button", name="Reset cash view").click()
            expect(path.locator("tbody tr")).to_have_count(2)
            path.get_by_label("Confirmation scope").select_option("0")
            path.get_by_role("button", name="Review original decision").click()
            expect(page.locator("#investment-records details[open]")).to_contain_text("Private-sale")
            self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('yelsky.investment.aa55bbaa'))"), record)
            record["sales"][0]["reference"] = "Private-buy"
            page.evaluate(save, record)
            refresh.click()
            path.locator("summary").click()
            expect(path).to_contain_text("Reconcile")
            expect(path.locator("table")).to_have_count(0)
            self.assertEqual(leaks, [])
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
