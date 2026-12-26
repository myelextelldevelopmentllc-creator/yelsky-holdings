"""Verify global trade and partner evidence in the local report, with no provider traffic."""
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


class TradeDirectionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_trade_and_mirror_coverage(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17", external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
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
        meta = dict(sourceid="2", page=1, pages=1, total=2, lastupdated="2026-01-06")
        series = [[meta, [dict(countryiso3code=code, country=dict(value=code),
                               indicator=dict(id=sid), date="2024", value=value)
                          for code, value in [("USA", 100), ("CAN", 60)]]]
                  for sid in ("TX.VAL.MRCH.CD.WT", "TM.VAL.MRCH.CD.WT")]
        page.route(origin+"world-indicators.json", lambda route: route.fulfill(json=series))
        try:
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            expect(page.locator("#economy-status")).to_contain_text("World Bank WDI")
            page.locator("#economy-country-a").select_option("USA")
            page.locator("#economy-country-b").select_option("CAN")
            page.locator("#economy-profile-year").select_option("2024")
            box = page.locator("#merchandise-balances")
            expect(box).to_contain_text("reporter totals with the world")
            expect(box).to_contain_text("No bilateral partner flow is inferred")
            panel = page.locator("#country-edges")
            panel.get_by_text("Trade dependencies", exact=False).click()
            expect(panel.get_by_label("Trade JSON")).to_be_hidden()
            panel.get_by_text("Optional private partner evidence", exact=True).click()
            packet = dict(reporter="USA", flow="export", start="2024-01-01", end="2024-12-31",
                          product="All goods", edition="Fixture", unit="USD",
                          edges=[dict(partner="CAN", value=60, known="2025-02-01", basis="FOB",
                                      confidence="reported", evidence="Fixture",
                                      mirror=dict(value=55, known="2025-03-01", basis="CIF", evidence="Mirror")),
                                 dict(partner="MEX", value=40, known="2026-02-01", basis="FOB",
                                      confidence="reported", evidence="Late")],
                          total=dict(value=100, known="2025-02-01", evidence="Fixture total"))
            panel.get_by_label("Trade JSON").set_input_files(
                dict(name="trade.json", mimeType="application/json", buffer=json.dumps(packet).encode()))
            expect(panel).to_contain_text("Partner HHI 5,200")
            # The private calendar and the public services release clock
            # belong to different datasets. Editing one must not change the other.
            services = panel.get_by_label("Services known through ET", exact=True)
            expect(services).to_have_attribute("type", "datetime-local")
            services_before = services.input_value()
            day = panel.get_by_label("Known through", exact=True)
            expect(day).to_have_attribute("type", "date")
            day.fill("2025-12-31")
            expect(panel).to_contain_text("Partner coverage 60%")
            expect(panel).to_contain_text("mirrors 1/1")
            expect(panel).to_contain_text("1 excluded by cutoff")
            expect(panel).to_contain_text("Matched exports − imports (USD) 5")
            day.fill("2025-02-15")
            expect(panel).to_contain_text("mirrors 0/1")
            expect(panel).to_contain_text("No eligible mirror reports")
            expect(panel).not_to_contain_text("MEX")
            panel.get_by_text("Clear trade", exact=True).click()
            expect(panel.locator("table")).to_have_count(0)
            expect(services).to_have_value(services_before)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
