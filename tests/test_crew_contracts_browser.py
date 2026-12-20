"""Check the public CCtCap evidence independently of imported contracts."""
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


class CrewNoticesBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_crew_notices(self):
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
            page.goto(origin+"#exposure")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#crew-notices")
            panel.locator("summary").click()
            rows = panel.locator("tbody tr")
            expect(rows).to_have_count(7)
            panel.get_by_label("Carrier").select_option("Boeing")
            expect(rows).to_have_count(3)
            panel.get_by_label("Procurement").select_option("sole")
            save = panel.get_by_role("button", name="Export NASA notices")
            expect(save).to_be_disabled()
            expect(rows).to_have_count(0)
            panel.get_by_label("Carrier").select_option("SpaceX")
            panel.get_by_label("Published through").fill("2026-09-17")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("1,436,438,446")
            with page.expect_download() as download:
                save.click()
            content = download.value.path().read_text(encoding="utf-8-sig")
            self.assertIn("4,927,306,350", content)
            self.assertNotIn("5.92 billion", content)
            panel.get_by_label("Published through").fill("")
            expect(rows).to_have_count(0)
            expect(save).to_be_disabled()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
