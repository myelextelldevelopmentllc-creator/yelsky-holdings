"""Public Census PSEO archive independent of the optional private extract."""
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


class GraduateHistoryBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_census_graduate_history(self):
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
            box = page.locator("#macro-evidence #census-graduate-history")
            box.locator("summary").click()
            expect(box.get_by_role("status")).to_contain_text("2016 USD")
            expect(box).to_contain_text("$92,632")
            field = box.get_by_label("Find field or destination")
            field.fill("Psych")
            expect(box.locator("tbody tr")).to_have_count(1)
            years = box.get_by_label("Years after graduation")
            years.select_option("5")
            expect(box).to_contain_text("$49,711")
            expect(box).not_to_contain_text("$62,116")
            box.get_by_label("Graduate outcome").select_option("destination")
            expect(field).to_have_value("")
            expect(box.locator("tbody tr")).to_have_count(10)
            expect(box.locator("a")).to_have_attribute("href",
                "https://demographics.texas.gov/Resources/TDC/Conference/a530df7c-e6ea-48f0-ac0c-06e16892b607/20200729_EarningsAndEmploymentOutcomesData.pdf#page=19")
            years.select_option("1")
            field.fill("new england")
            expect(box.locator("tbody tr").last.locator("td").last).to_have_text("0%")
            save = box.get_by_role("button", name="Export graduate outcomes")
            with page.expect_download() as pending:
                save.click()
            data = pending.value.path().read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(data), 2)
            self.assertIn("New England", data[-1])
            self.assertIn("#page=18", data[-1])
            self.assertNotIn("Psychology", data[-1])
            box.get_by_label("Presentation cutoff").fill("2020-07-28")
            expect(box.locator("a, table")).to_have_count(0)
            expect(save).to_be_disabled()
            expect(box).to_contain_text("No archived")
            expect(page.locator("#macro-evidence").get_by_label("Published extract JSON")).to_have_value("")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
