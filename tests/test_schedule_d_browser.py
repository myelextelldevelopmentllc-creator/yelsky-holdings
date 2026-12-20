"""Exercise Census district reference and cutoff-bound USITC revisions."""
import json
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


class ScheduleDBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_directory_and_revisions(self):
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
            page.goto(origin+"#atlas")
            page.wait_for_function("window.yelskyReportReady === true")
            directory = page.locator("#customs-codebook")
            directory.locator("summary").click()
            expect(directory).to_contain_text("475 matching")
            directory.get_by_label("Code or place").fill("5381")
            expect(directory).to_contain_text("SUGAR LAND")
            expect(directory.locator("tbody tr")).to_have_count(1)
            page.get_by_text("Import dated observations", exact=True).click()
            through = page.locator("#atlas-through")
            initial = through.input_value()
            self.assertTrue(initial)
            through.fill("2099-01-01")
            expect(directory).to_contain_text("Check the Atlas Through date")
            expect(directory.locator("table")).to_have_count(0)
            through.fill(initial)
            expect(directory).to_contain_text("SUGAR LAND")
            through.fill("2025-05-01")
            expect(directory.locator("table")).to_have_count(0)
            panel = page.locator("#customs-districts")
            panel.locator("summary").first.click()
            a = dict(month="2025-01", product="010101", district="01", partner="CAN",
                     known="2025-03-02", citation="Synthetic", value=100)
            packet = dict(source="USITC DataWeb", unit="USD", flow="general imports", basis="Customs",
                          edition="HS2022", rows=[a, dict(a, known="2025-05-01", value=80, citation="Revised"),
                                                  dict(a, month="2025-02", known="2025-04-01", value=130)])
            panel.get_by_label("District trade JSON").set_input_files(
                dict(name="test.json", mimeType="application/json", buffer=json.dumps(packet).encode()))
            expect(panel).to_contain_text("revision USD -20")
            page.locator("#atlas-through").fill("2025-04-30")
            expect(panel).not_to_contain_text("Revised")
            save = panel.get_by_role("button", name="Export selected district pairs")
            with page.expect_download() as download:
                save.click()
            content = download.value.path().read_text(encoding="utf-8-sig")
            self.assertNotIn("Revised", content)
            self.assertIn("2025-04-30", content)
            panel.get_by_text("Clear district trade").click()
            expect(save).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
