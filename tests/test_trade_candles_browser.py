"""Show observed candles only within unbroken runs of ordered trade bins."""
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


class IntradayCandleBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_observed_candles(self):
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
            page.goto(origin+"#terminal")
            page.wait_for_function("window.yelskyReportReady === true")
            page.locator('[data-terminal-tab="charts"]').click()
            panel = page.locator("#intraday-sample")
            panel.locator("summary").first.click()
            a = dict(id="first", instrument="Example", venue="TEST", type="trade", price=100, shares=5,
                     eligible=True, time="2026-01-02T10:00:00Z", known="2026-01-02T10:00:00Z",
                     version=1, sequence=1, cancelled=False)
            second = dict(a, id="second", price=101, sequence=2)
            last = dict(a, id="third", price=90, time="2026-01-02T10:02:00Z", known="2026-01-02T10:02:00Z")

            def load(rows):
                data = dict(instrument="Example", venue="TEST", currency="USD", unit="shares",
                            session="Example", source="Fixture", eligibility="Regular",
                            start=a["time"], end="2026-01-02T10:03:00Z", rows=rows)
                panel.get_by_label("Observations JSON").set_input_files(
                    dict(name="sample.json", mimeType="application/json", buffer=json.dumps(data).encode()))

            load([last, second, a])
            windows = panel.get_by_label("Continuous window UTC")
            expect(windows.locator("option")).to_have_count(2)
            expect(panel.locator("output")).to_contain_text("close 90")
            windows.select_option("0")
            expect(panel.locator("output")).to_contain_text("open 100")
            expect(panel.locator("output")).to_contain_text("close 101")
            panel.get_by_label("Sample interval").select_option("5")
            expect(windows.locator("option")).to_have_count(1)
            expect(panel.locator("output")).to_contain_text("volume 15")
            load([a, dict(second, sequence=None)])
            expect(panel).to_contain_text("Check sequence")
            expect(panel.locator("svg")).to_have_count(0)
            expect(panel).to_contain_text("100.5")
            panel.get_by_text("Clear observations", exact=True).click()
            expect(panel.locator("table, svg")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
