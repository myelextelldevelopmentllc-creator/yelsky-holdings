"""Use packaged public observations with external requests blocked."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import unittest

from research.report import build_report

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class ResidentialElectricityBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_electricity(self):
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
            page.locator("#global-releases > summary").click()
            panel = page.locator("#residential-electricity")
            panel.locator("summary").click()
            search = panel.get_by_label("Find state")
            mode = panel.get_by_label("Electricity view")
            through = page.locator("#atlas-through")
            rows = panel.locator("tbody tr")
            expect(rows).to_have_count(12)
            expect(rows.first).to_contain_text("Alabama")
            panel.get_by_role("button", name="More states").click()
            expect(rows.first).not_to_contain_text("Alabama")
            search.fill("HI")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("Hawaii")
            expect(rows).to_contain_text("221.3")
            expect(panel).to_contain_text("DOE LEAD")
            mode.select_option("Renters")
            expect(rows).to_contain_text("208.6")
            expect(rows).to_contain_text("2.9")
            search.fill("")
            panel.get_by_label("Order by").select_option("Income share %")
            expect(rows.first).to_contain_text("Alabama")
            through.fill("2025-01-31")
            expect(rows).to_have_count(0)
            expect(panel.locator("a")).to_have_count(0)
            through.fill("2025-02-01")
            expect(rows).to_have_count(12)
            mode.select_option("Bills and income")
            search.fill("CO")
            through.fill("2025-09-11")
            expect(rows).to_contain_text("97,113")
            expect(rows).not_to_contain_text("100.57")
            through.fill("2025-10-07")
            expect(rows).to_contain_text("100.57")
            expect(panel).to_contain_text("different populations")
            mode.select_option("Price change")
            through.fill("2026-11-23")
            expect(rows).to_have_count(0)
            export = panel.get_by_role("button", name="Export filtered states")
            expect(export).to_have_count(0)
            through.fill("2026-11-24")
            expect(rows).to_contain_text("17.88")
            expect(rows).to_contain_text("+1.39")
            expect(panel).to_contain_text("preliminary")
            with page.expect_download() as download:
                export.click()
            payload = json.loads(download.value.path().read_text(encoding="utf-8"))
            self.assertEqual(payload["through"], "2026-11-24")
            self.assertEqual([r["fips"] for r in payload["rows"]], ["08"])
            self.assertEqual(payload["rows"][0]["values"][:3], [16.49, 17.88, 1.39])
            search.fill("Not a state")
            expect(rows).to_have_count(0)
            expect(export).to_have_count(0)
            through.fill("")
            expect(panel).to_contain_text("valid Through date")
            expect(panel.locator("a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
