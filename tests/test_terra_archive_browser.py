"""Check publication and archive dates for Terra MODIS in a generated report."""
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


class TerraArchiveBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_archive_and_processing_cutoffs(self):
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
            panel = page.locator("#sensor-notice")
            panel.locator("summary").click()
            cutoff = panel.get_by_label("Notice through (UTC)")
            expect(panel).to_contain_text("Observed end confirmed")
            expect(panel).to_contain_text("historical products remain accessible")
            expect(panel).to_contain_text("transition notice")
            expect(panel.locator("a[href='https://forum.earthdata.nasa.gov/viewtopic.php?t=8395']")).to_have_count(1)
            expect(panel.locator("a[href='https://forum.earthdata.nasa.gov/viewtopic.php?t=8410']")).to_have_count(1)
            cutoff.fill("2026-12-02")
            expect(panel).to_contain_text("Not recorded through this date")
            expect(panel.locator("a[href*='earthdata.nasa.gov']")).to_have_count(0)
            cutoff.fill("2026-12-03")
            expect(panel.locator("a[href='https://forum.earthdata.nasa.gov/viewtopic.php?t=8395']")).to_have_count(1)
            expect(panel.locator("a[href='https://forum.earthdata.nasa.gov/viewtopic.php?t=8410']")).to_have_count(0)
            cutoff.fill("2026-12-09")
            expect(panel.locator("a[href='https://mcst.gsfc.nasa.gov/news/terra-modis-end-science']")).to_have_count(1)
            expect(panel.locator("a[href='https://forum.earthdata.nasa.gov/viewtopic.php?t=8410']")).to_have_count(0)
            cutoff.fill("2026-12-10")
            expect(panel.locator("a[href='https://forum.earthdata.nasa.gov/viewtopic.php?t=8410']")).to_have_count(1)
            expect(panel).to_contain_text("MODIS land Version 7")
            expect(panel.locator("a")).to_have_count(4)
            cutoff.fill("2026-12-07")
            expect(panel).to_contain_text("Observed end unconfirmed")
            expect(panel).not_to_contain_text("Version 7")
            expect(panel.locator("a[href*='mcst.gsfc']")).to_have_count(0)
            cutoff.fill("2026-11-26")
            expect(panel.locator("table, a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
