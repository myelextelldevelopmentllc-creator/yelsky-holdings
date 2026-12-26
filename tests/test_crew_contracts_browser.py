"""Check the public CCtCap evidence independently of imported contracts."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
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
            executable = pw.chromium.executable_path
            if not Path(executable).exists():
                executable = shutil.which("chromium")
            if not executable:
                self.skipTest("requires Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch(executable_path=executable)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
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
            expect(rows).to_have_count(18)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            through = panel.get_by_label("Published through")
            basis = panel.get_by_label("Value basis")
            save = panel.get_by_role("button", name="Export NASA notices")

            def download_rows():
                with page.expect_download() as download:
                    save.click()
                with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
                    exported = list(csv.DictReader(stream))
                self.assertEqual([r["Source"] for r in exported],
                                 rows.locator("a").evaluate_all("links => links.map(a => a.href)"))
                self.assertTrue(all(r["Published through"] == through.input_value() for r in exported))
                return exported

            through.fill("2017-02-28")
            basis.select_option("Mission order")
            expect(rows).to_have_count(4)
            expect(panel.locator("a[href*='spm_feb']")).to_have_count(0)
            through.fill("2017-03-01")
            expect(rows).to_have_count(6)
            receipt = download_rows()[0]
            self.assertEqual((receipt["Published"], receipt["Eligible from"], receipt["Missions ordered at notice"]),
                             ("2017-02", "2017-03-01", "6"))
            basis.select_option("Intent")
            through.fill("2022-05-31")
            expect(save).to_be_disabled()
            through.fill("2022-06-01")
            expect(rows).to_have_count(1)
            receipt = download_rows()[0]
            self.assertEqual((receipt["Sourcing"], receipt["Value (USD)"], receipt["Missions ordered at notice"]),
                             ("Sole-source intent", "Not stated", ""))
            basis.select_option("")
            expect(panel.locator("a[href*='more-crew-flights']")).to_have_count(0)
            through.fill("2026-06-29")
            panel.get_by_role("combobox", name="Source", exact=True).select_option("NASA OIG")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("287.2 million")
            through.fill("2026-06-30")
            expect(rows).to_have_count(4)
            basis.select_option("Payment")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("17 million")
            self.assertTrue(download_rows()[0]["Source"].endswith("#page=26"))
            basis.select_option("")
            panel.get_by_role("combobox", name="Source", exact=True).select_option("")
            through.fill("2026-12-20")
            panel.get_by_label("Carrier").select_option("Boeing")
            expect(rows).to_have_count(7)
            expect(rows.nth(1)).to_contain_text("4 + 2 options")
            expect(rows.nth(1)).to_contain_text("Uncrewed Starliner-1")
            panel.get_by_label("Procurement").select_option("sole")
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
            self.assertNotIn("three-crew-flights-to-space-station/", content)
            through.fill("2026-09-18")
            expect(rows).to_have_count(2)
            self.assertEqual(download_rows()[0]["Missions ordered at notice"], "17")
            through.fill("2026-12-21")
            expect(save).to_be_disabled()
            expect(rows).to_have_count(0)
            through.fill("")
            expect(rows).to_have_count(0)
            expect(save).to_be_disabled()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
