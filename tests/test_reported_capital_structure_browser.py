"""Check capitalization measures, date cutoffs and filed series on a generated report."""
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


class CapitalStructureBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_source_reconciliation(self):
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
            page.goto(origin+"#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#disclosure-pairs")
            panel.locator(":scope > summary").click()
            box = panel.locator("#reported-capital-structure")
            box.locator("summary").click()
            expect(panel.get_by_label("Disclosure JSON")).to_be_hidden()
            date = box.get_by_label("Documents filed through")
            scope = box.get_by_label("Measure", exact=True)
            period = box.get_by_label("Fiscal period")
            expect(box).to_contain_text("80,111")
            expect(box).to_contain_text("41.68%")
            expect(box.locator("thead th")).to_have_count(4)
            period.select_option("2025-09-27")
            expect(box).not_to_contain_text("80,111")
            expect(box).to_contain_text("57.23%")
            scope.select_option("debt")
            expect(box).to_contain_text("12,350")
            expect(box).to_contain_text("86,781 + new series 4,500 = 91,281")
            expect(box.locator('a[href*="ef20048691_ex4-1.htm"]')).to_have_count(1)
            scope.select_option("due")
            expect(box).to_contain_text("12,393")
            expect(box).not_to_contain_text("12,350")
            period.select_option("")
            expect(box.locator("table")).to_have_count(3)
            date.fill("2026-11-02")
            expect(box.locator("table")).to_have_count(2)
            expect(box.locator('a[href*="000032019326000026"]')).to_have_count(0)
            scope.select_option("series")
            expect(period).to_be_disabled()
            expect(box.locator("tbody tr")).to_have_count(4)
            expect(box).to_contain_text("4.322%")
            expect(box).to_contain_text("194.5")
            date.fill("2025-05-11")
            expect(box.locator("a, table")).to_have_count(0)
            scope.select_option("book")
            expect(box).to_contain_text("106,629")
            date.fill("")
            expect(box.locator("table, a")).to_have_count(0)
            expect(box).to_contain_text("Choose a filing cutoff")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
