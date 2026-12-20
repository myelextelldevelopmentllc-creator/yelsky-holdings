"""Exercise BEA release clock, direction, restated balances and export."""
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


class BEAPaymentsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_payments_releases(self):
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
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            box = page.locator("#bea-payments")
            box.locator("summary").click()
            history = box.locator("table").last
            expect(history.locator("tbody tr")).to_have_count(14)
            expect(history).to_contain_text("-361.410")
            expect(history).to_contain_text("-13.938")
            box.get_by_label("Payments quarter").select_option("2026-Q2")
            expect(box.locator("table").first.locator("tbody tr")).to_have_count(2)
            expect(box).to_contain_text("Revision in current balance -13.938")
            box.get_by_label("Payments detail").select_option("Goods and services")
            box.get_by_label("Trade direction").select_option("Imports first")
            expect(history.locator("th").nth(1)).to_have_text("Imports")
            expect(history.locator("tbody tr").first).to_contain_text("-298.703")
            time = box.get_by_label("BEA known through ET")
            time.fill("2026-12-18T08:29")
            expect(history.locator("tbody tr")).to_have_count(13)
            expect(box).not_to_contain_text("2026-Q3")
            with page.expect_download() as export:
                box.get_by_role("button", name="Export BEA editions").click()
            csv = export.value.path().read_text(encoding="utf-8-sig")
            self.assertIn("2026-09-24T08:30:00-04:00", csv)
            self.assertNotIn("361.41", csv)
            time.fill("2026-12-18T08:30")
            box.get_by_label("Payments detail").select_option("Financial account")
            expect(history).to_contain_text("-491.872")
            expect(box.locator("a").first).to_have_attribute(
                "href", "https://www.bea.gov/sites/default/files/2026-12/ita-iip326-hist.pdf")
            time.fill("2023-12-20T08:29")
            expect(box.locator("a,table")).to_have_count(0)
            expect(box).to_contain_text("No BEA edition")
            box.get_by_role("button", name="Latest release").click()
            expect(history.locator("tbody tr")).to_have_count(14)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
