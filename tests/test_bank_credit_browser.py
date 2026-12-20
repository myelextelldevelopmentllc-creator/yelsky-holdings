"""Exercise the FDIC release history and separate survey and rate vintages."""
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


class BankCreditBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_bank_credit(self):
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
            box = page.locator("#bank-credit-history")
            box.locator("summary").first.click()
            rows = box.locator("tbody tr")
            expect(rows).to_have_count(4)
            expect(rows.first).to_contain_text("14,195,756.741")
            expect(rows.first).to_contain_text("0.934%")
            box.get_by_label("Bank measure").select_option("Funding and capital")
            expect(rows.first).to_contain_text("20,899,551.045")
            box.get_by_label("Bank measure").select_option("Credit conditions")
            expect(rows.first).to_contain_text("284.33")
            box.get_by_label("Credit history").select_option("43")
            expect(rows).to_have_count(43)
            expect(rows.filter(has_text="Watch")).to_have_count(3)
            box.get_by_label("Credit quarter").select_option("2024-Q1")
            expect(rows.first).to_contain_text("Watch")
            with page.expect_download() as item:
                box.get_by_role("button", name="Export credit evidence").click()
            csv = item.value.path().read_text(encoding="utf-8-sig")
            self.assertIn("prime_less_treasury_bp", csv)
            self.assertNotIn("2026-Q3", csv)
            day = box.get_by_label("Credit data through")
            day.fill("2026-11-24")
            expect(rows.first).to_contain_text("Spread edition absent")
            box.get_by_label("FDIC edition").select_option("FDIC Table II-A")
            expect(rows).to_have_count(5)
            expect(rows.filter(has_text="No FDIC row")).to_have_count(2)
            day.fill("2026-05-26")
            expect(box).to_contain_text("No packaged FDIC")
            expect(box.locator("table,a")).to_have_count(0)
            day.fill("2026-12-01")
            expect(rows).to_have_count(43)
            box.get_by_text("Sources, timing and method", exact=True).click()
            expect(box.get_by_role("link", name="DRTSCILM")).to_have_attribute(
                "href", "https://fred.stlouisfed.org/series/DRTSCILM")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
