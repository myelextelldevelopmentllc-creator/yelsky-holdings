"""Compare issuer-reported trading activity and private aligned cells independently."""
from functools import partial
import json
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


class VenueVolumeBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_platform_cutoffs(self):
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
            panel = page.locator("#market-activity")
            panel.locator(":scope > summary").click()
            box = panel.locator("#venue-volume-reports")
            box.locator("summary").click()
            expect(panel.get_by_label("Local aggregates")).to_be_hidden()
            date = box.get_by_label("Volumes filed through")
            venue = box.get_by_label("Platform", exact=True)
            search = box.get_by_label("Filter measures")
            expect(box.locator("tbody tr")).to_have_count(12)
            expect(venue).to_have_value("0001278021")
            search.fill("Total rates")
            expect(box.locator("tbody tr")).to_have_count(1)
            expect(box).to_contain_text("1,806,677")
            venue.select_option("0001758730")
            expect(search).to_have_value("")
            expect(box.locator("tbody tr")).to_have_count(6)
            expect(box).not_to_contain_text("1,806,677")
            box.get_by_label("Order", exact=True).select_option("volume")
            expect(box.locator("tbody tr").first).to_contain_text("125,463,492")
            venue.select_option("0001278021")
            date.fill("2026-11-05")
            expect(venue).to_have_value("0001758730")
            expect(box.locator('a[href*="mktx-"]')).to_have_count(0)
            date.fill("2026-10-28")
            expect(box.locator("a,table")).to_have_count(0)
            expect(box).to_contain_text("No eligible volume filings")
            panel.get_by_text("Optional private aggregates", exact=True).click()
            first = dict(kind="otc", source="Synthetic", id="T", universe="Test only", frequency="Weekly",
                         definition="Matched shares", market="OTC equity", venue="Test venue", event=None,
                         start="2026-01-05", end="2026-01-11", published="2026-01-12",
                         known="2026-01-13", shares=50)
            second = dict(first, start="2026-01-12", end="2026-01-18", published="2026-01-19",
                          known="2026-01-20", shares=60)
            panel.get_by_label("Local aggregates").set_input_files({
                "name": "synthetic.json", "mimeType": "application/json",
                "buffer": json.dumps([first, second]).encode()})
            expect(panel).to_contain_text("+20.00%")
            expect(panel).to_contain_text("Missing prior period")
            panel.get_by_label("Known through").fill("2026-01-19")
            expect(panel).not_to_contain_text("+20.00%")
            panel.get_by_text("Clear activity", exact=True).click()
            expect(panel.locator("table")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
