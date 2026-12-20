"""Check issuer-specific disclosures, dated language and agency status in the web report."""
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


class DisclosureCasesBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_disclosures(self):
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
            panel = page.locator("#disclosure-history")
            panel.locator("summary").click()
            date = panel.get_by_label("Filed before")
            company = panel.get_by_label("Company and report")
            status = panel.get_by_role("status")
            expect(company).to_have_value("0001628280-26-024066")
            expect(panel).to_contain_text("≈160 (25%)")
            expect(panel).to_contain_text("Notice date cue 2026-12-10")
            expect(panel).to_contain_text("No estimate in amendment")
            expect(status).to_contain_text("Counts overlap")
            date.fill("2026-12-14")
            expect(panel).not_to_contain_text("Phase 2")
            expect(panel).not_to_contain_text("2027")
            expect(panel).to_contain_text("11.5–15")
            with page.expect_download() as saved:
                panel.get_by_role("button", name="Export evidence").click()
            records = saved.value.path().read_text(encoding="utf-8")
            self.assertIn("0001628280-26-024066", records)
            self.assertNotIn("0001628280-26-078897", records)
            self.assertNotIn("2027", records)
            company.select_option("0001837240-24-000168")
            expect(panel).to_contain_text("Adverse controls conclusion")
            expect(panel).to_contain_text("Prospective remediation")
            expect(panel.locator('a[href*="/1500435/"]')).to_have_count(0)
            date.fill("2024-12-04")
            expect(status).to_contain_text("Non-reliance notice")
            expect(panel).not_to_contain_text("Adverse controls conclusion")
            company.select_option("0001193125-12-431883")
            expect(panel.locator('a[href*="/1837240/"]')).to_have_count(0)
            expect(panel).to_contain_text("2019 Q3")
            expect(panel).to_contain_text("2018-08-14")
            expect(panel).to_contain_text("2016-12-19")
            date.fill("2016-12-20")
            expect(panel).not_to_contain_text("2016-12-19")
            expect(panel).not_to_contain_text("2019 Q3")
            expect(panel).to_contain_text("Reported in force")
            date.fill("2012-10-24")
            expect(company).to_be_disabled()
            expect(panel.get_by_role("table")).to_have_count(0)
            expect(panel.locator("a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
