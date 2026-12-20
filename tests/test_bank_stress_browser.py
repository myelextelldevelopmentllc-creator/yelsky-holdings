"""Check Fed stress comparisons with no imported rows or network access."""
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


class BankStressBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_bank_stress(self):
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
            box = page.locator("#bank-stress-history")
            box.locator("summary").click()
            expect(box.locator("tbody tr")).to_have_count(33)
            expect(box).to_contain_text("2026-Q1 through 2028-Q1")
            expect(box.locator("a")).to_have_attribute(
                "href", "https://www.federalreserve.gov/publications/files/2026-dfast-results-20260624.pdf#page=20")
            box.get_by_label("CET1 threshold (%)").fill("10")
            expect(box).to_contain_text("13 of 32")
            box.get_by_label("Stress institution").select_option("First Citizens")
            expect(box.locator("tbody tr")).to_have_count(2)
            expect(box.locator("tbody tr").last.locator("td")).to_have_text(
                ["First Citizens", "11.2%", "6.7%", "6.7%", "+450", "+220", "-330"])
            with page.expect_download() as item:
                box.get_by_role("button", name="Export stress comparison").click()
            csv = item.value.path().read_text(encoding="utf-8-sig")
            self.assertIn("First Citizens", csv)
            self.assertNotIn("Charles Schwab", csv)
            box.get_by_label("Stress exercise").select_option("2025")
            expect(box).to_contain_text("Revised 2025-09-30")
            expect(box.locator("tbody tr")).to_have_count(23)
            expect(box).not_to_contain_text("First Citizens")
            box.get_by_label("CET1 threshold (%)").fill("-2")
            expect(box.locator("table")).to_have_count(0)
            box.get_by_role("button", name="Reset threshold").click()
            expect(box.get_by_label("CET1 threshold (%)")).to_have_value("4.5")
            end = box.get_by_label("Fed editions through")
            end.fill("2025-09-29")
            expect(box.locator("table,a")).to_have_count(0)
            expect(box).to_contain_text("No packaged exercise")
            end.fill("2026-06-24")
            expect(box.locator("tbody tr")).to_have_count(33)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
