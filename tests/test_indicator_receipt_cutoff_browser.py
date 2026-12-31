"""Public time selection is shared, including failed refreshes. Loopback only."""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import unittest

from research.report import build_report


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class IndicatorReceiptCutoff(unittest.TestCase):
    def test_report_clock_and_recovery(self):
        from test_research import ResearchTests
        from playwright.sync_api import expect, sync_playwright

        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
            origin = f"http://127.0.0.1:{server.server_port}/"
            t = Thread(target=server.serve_forever, daemon=True)
            t.start()
            self.addCleanup(t.join)
            self.addCleanup(server.shutdown)
            with sync_playwright() as pw:
                browser = pw.chromium.launch()
                try:
                    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            page = browser.new_page(viewport={"width": width,"height":960}, service_workers="block")
                            try:
                                self.check_page(page, origin, expect)
                            finally:
                                page.close()
                finally:
                    browser.close()

    def check_page(self, page, origin, expect):
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.clock.set_fixed_time(datetime(2026, 12, 31, 22, tzinfo=timezone.utc))
        payload = {"checked":"2026-12-31T20:14:17Z",
                   "series":{"CPI":[["2026-11",123]],"t10y":[["2026-12-29",3.75]]}}
        fail = False

        def intercept(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            if route.request.url == "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series":
                self.assertNotIn("authorization", route.request.headers)
                return route.fulfill(status=503 if fail else 200, json=payload,
                                     headers={"Access-Control-Allow-Origin":"*"})
            return route.abort()

        page.route("**/*", intercept)
        page.goto(origin+"#storage")
        panel = page.locator("#provider-status")
        panel.locator("summary").first.click()
        expect(panel).to_contain_text("2 published series")
        panel.get_by_label("Public indicator dates").select_option("report")
        expect(panel).not_to_contain_text("3.75")
        panel.get_by_role("button", name="Check connections").click()
        expect(panel).to_contain_text("Receipt after 2026-12-20 withheld")
        expect(panel).to_contain_text("2026-11-24")
        page.evaluate("location.hash='desk'")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        area = page.locator("#official-series")
        clock = area.get_by_label("Public indicator dates")
        expect(clock).to_have_value("report")
        area.locator("#load-series").click()
        expect(area).to_contain_text("Receipt after 2026-12-20 withheld")
        expect(area.locator("[data-series]")).to_have_count(0)
        expect(area.locator('[data-reference="power"]')).to_contain_text("2026-11-24")
        fail = True
        area.locator("#load-series").click()
        expect(area).to_contain_text("Indicator refresh unavailable")
        expect(area.locator('[data-reference="power"]')).to_contain_text("2026-11-24")
        expect(area).not_to_contain_text("Published table · 2026-12-22")
        fail = False
        clock.select_option("latest")
        expect(area.locator("[data-reference]")).to_have_count(0)
        area.locator("#load-series").click()
        expect(area.locator("[data-series]")).to_have_count(2)
        expect(area.locator('[data-reference="power"]')).to_contain_text("2026-12-22")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
        self.assertEqual(errors, [])
