"""Compare both language anchors on an issuer exhibit before and after its filing."""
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


class LanguageReviewBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_filed_anchors(self):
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
            box = panel.locator("#filed-language-review")
            box.locator("summary").click()
            expect(panel.get_by_label("Disclosure JSON")).to_be_hidden()
            expect(box).to_contain_text("Issuer-filed language versions")
            expect(box).to_contain_text("leaves month and day blank")
            expect(box.locator("tbody tr")).to_have_count(5)
            pick = box.get_by_label("Issuer and exhibit")
            pick.select_option("0001571049-17-008361")
            expect(box).to_contain_text("2017年9月18日")
            expect(box).not_to_contain_text("leaves month and day blank")
            box.get_by_label("Clause", exact=True).select_option(label="§13 · Conflict")
            expect(box.locator("tbody tr")).to_have_count(1)
            expect(box.locator("a[lang=zh-Hans]")).to_contain_text("应以中文版为准")
            expect(box.locator("a[lang=en]")).to_contain_text("shall govern")
            for link in box.locator("tbody a").all():
                self.assertIn("t1702779_ex10-1.htm#:~:text=", link.get_attribute("href"))
            through = box.get_by_label("Exhibits filed through")
            through.fill("2017-10-29")
            expect(pick).to_have_value("0001144204-17-023266")
            expect(box.locator("tbody tr")).to_have_count(5)
            expect(box.locator("a[lang=en]").last).to_contain_text("shall prevail")
            expect(box).not_to_contain_text("Senmiao")
            through.fill("2017-04-27")
            expect(box.locator("table, a")).to_have_count(0)
            expect(box).to_contain_text("No paired exhibits")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
