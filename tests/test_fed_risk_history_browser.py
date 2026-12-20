"""Exercise the packaged H.10 archive and private input transitions in Chromium."""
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


class FedRiskHistoryBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_fed_risk_history(self):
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
            page.goto(origin+"#risk")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#risk-history")
            use = panel.get_by_role("button", name="Use published rates")
            primary = panel.get_by_label("H.10 currency", exact=True)
            comparison = panel.get_by_label("H.10 benchmark", exact=True)
            end = panel.get_by_label("H.10 released through")
            comparison.select_option("JPY")
            use.click()
            expect(panel).to_contain_text("61 historical returns")
            expect(panel).to_contain_text("EUR vs JPY in USD")
            expect(panel.locator("#risk-drawdown svg")).to_be_visible()
            evidence = panel.locator("#risk-fx-sources")
            evidence.locator("summary").click()
            expect(evidence.locator("tbody tr")).to_have_count(65)
            expect(evidence.locator("a").last).to_have_attribute(
                "href", "https://www.federalreserve.gov/releases/h10/20261214/")
            expect(evidence).to_contain_text("154.4200 JPY/USD")
            with page.expect_download() as download:
                evidence.get_by_role("button", name="Export H.10 evidence").click()
            body = download.value.path().read_text(encoding="utf-8-sig")
            self.assertIn("cumulative_gap_contribution_pp", body)
            self.assertIn("2026-09-14", body)
            self.assertNotIn("2026-12-18", body)
            primary.select_option("JPY")
            expect(panel.locator("table,svg")).to_have_count(0)
            use.click()
            expect(panel).to_contain_text("different H.10 currencies")
            primary.select_option("AUD")
            end.fill("2026-11-01")
            use.click()
            expect(panel).to_contain_text("Fewer than 30")
            end.fill("2026-11-02")
            use.click()
            expect(panel).to_contain_text("released through 2026-11-02")
            expect(evidence.locator("tbody tr")).to_have_count(35)
            panel.get_by_text("Enter or paste history", exact=True).click()
            draft = panel.get_by_label("Private risk observations")
            draft.fill("My unfinished draft")
            expect(evidence).to_have_count(0)
            use.click()
            expect(draft).to_have_value("My unfinished draft")
            panel.get_by_role("button", name="Clear returns").click()
            expect(draft).to_have_value("")
            expect(panel.locator("table,svg")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
