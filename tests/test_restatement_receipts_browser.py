"""Check amended statements and receipt cutoffs without outside network access."""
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


class RestatementBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_switch_and_non_reliance(self):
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
            page.goto(origin+"#brain")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#restatement-receipts")
            panel.locator("summary").click()
            date = panel.get_by_label("Filed before")
            company = panel.get_by_label("Company and report")
            status = panel.get_by_role("status")
            expect(company).to_have_value("0001837240-24-000168")
            expect(panel).to_contain_text("1,223,613")
            expect(panel).to_contain_text("470,338")
            expect(panel.locator("a")).to_have_count(8)
            expect(panel.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1837240/000183724024000168/sym-20240629.htm")
            date.fill("2024-12-04")
            expect(status).to_contain_text("Do not rely")
            expect(panel).not_to_contain_text("1,223,613")
            expect(panel.locator("a")).to_have_count(6)
            date.fill("2024-11-27")
            expect(panel.locator("a")).to_have_count(4)
            expect(panel).not_to_contain_text("unbillable")
            date.fill("2024-11-18")
            expect(status).to_contain_text("Original filing")
            expect(panel.locator("a")).to_have_count(2)
            company.select_option("0001041657-10-000006")
            expect(panel.locator('a[href*="/1837240/"]')).to_have_count(0)
            expect(panel).to_contain_text("195,828")
            expect(panel).to_contain_text("net loss stayed the same")
            date.fill("2010-07-28")
            expect(panel.locator("a")).to_have_count(2)
            expect(panel).not_to_contain_text("195,828")
            with page.expect_download() as saved:
                panel.get_by_role("button", name="Export comparison").click()
            text = saved.value.path().read_text(encoding="utf-8")
            self.assertIn("248053", text)
            self.assertNotIn("195828", text)
            self.assertNotIn("0001837240", text)
            date.fill("2010-04-01")
            expect(company).to_be_disabled()
            expect(panel.locator("a")).to_have_count(0)
            expect(panel.get_by_role("table")).to_have_count(0)
            panel.get_by_role("button", name="Latest report date").click()
            expect(company).to_be_enabled()
            expect(panel).to_contain_text("1,223,613")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
