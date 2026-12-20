"""USDA progress, stale-state clearing and yield scenarios at six viewport widths."""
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


class NASSPlantingBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_replay(self):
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
            panel = page.locator("#crop-replay")
            panel.locator("summary").click()
            status = panel.get_by_role("status")
            expect(status).to_contain_text("8 scored seasons")
            expect(status).to_contain_text("Model error is higher")
            expect(panel.locator('a[href$="/prog2226.pdf#page=1"]')).to_have_count(1)
            expect(panel.locator('a[href$="/cropan26.pdf#page=3"]')).to_have_count(1)
            scenario = panel.locator('[aria-live="polite"]')
            expect(scenario).to_contain_text("188.73")
            shift = panel.get_by_label("Change (pp)")
            shift.fill("2")
            expect(scenario).to_contain_text("95%")
            expect(scenario).to_contain_text("189.35")
            shift.fill("-10")
            expect(scenario).to_contain_text("Keep the assumed share")
            expect(scenario).not_to_contain_text("189.35")
            panel.get_by_role("button", name="Reset change").click()
            expect(shift).to_have_value("0")
            panel.get_by_label("Test season").select_option("2019")
            expect(scenario).to_contain_text("Original outside range")
            panel.get_by_label("Crop", exact=True).select_option("soy")
            panel.get_by_label("Stage", exact=True).select_option("emerged")
            panel.get_by_label("Week", exact=True).select_option("prior")
            expect(scenario).to_contain_text("53.56")
            date = panel.get_by_label("Known through")
            date.fill("2026-05-25")
            expect(panel.locator('a[href*="prog2126.pdf"]')).to_have_count(0)
            expect(scenario).not_to_contain_text("53.56")
            date.fill("2026-05-26")
            expect(scenario).to_contain_text("49%")
            with page.expect_download() as exported:
                panel.get_by_role("button", name="Export replay").click()
            text = exported.value.path().read_text(encoding="utf-8")
            self.assertIn("prog2126.pdf", text)
            self.assertNotIn("prog2226.pdf", text)
            date.fill("2010-05-23")
            expect(panel.get_by_role("table")).to_have_count(0)
            expect(panel.locator("a")).to_have_count(0)
            expect(shift).to_be_disabled()
            expect(status).to_contain_text("No USDA observations")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
