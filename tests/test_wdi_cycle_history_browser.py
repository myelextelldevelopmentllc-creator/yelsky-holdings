"""Check country scope, missing years and stale WDI responses using a loopback fixture."""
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


class CycleHistoryBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_cycle_history(self):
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
        def serve(route):
            self.assertNotIn("authorization", route.request.headers)
            pages = []
            for idx, code in enumerate(["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","BN.CAB.XOKA.GD.ZS"]):
                rows = [dict(countryiso3code=c,indicator=dict(id=code),date=year,
                             value=1 if year=="2023" else values[idx])
                        for c, values in [("USA",[2,3,6,-5]),("CAN",[3,2,2,10]),("MEX",[-1,10,7,-8])]
                        for year in ("2023","2024")]
                pages.append([dict(sourceid="2",page=1,pages=1,total=len(rows),lastupdated="2026-02-01"),rows])
            route.fulfill(json=pages)


        page.route("**/world-indicators.json", serve)
        try:
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            panel = page.locator("#country-cycle")
            panel.locator("summary").click()
            panel.get_by_label("Cycle observation year").fill("2024")
            group = panel.get_by_label("Peer group")
            group.select_option(label="North America")
            run = panel.get_by_role("button", name="Compare annual cycles")
            run.click()
            expect(panel).to_contain_text("3/3 complete")
            drill = panel.locator("#cycle-history")
            inspect = drill.get_by_role("button", name="Inspect cycle history")
            inspect.click()
            expect(drill.locator("table").first.locator("tbody tr")).to_have_count(5)
            expect(drill).to_contain_text("Missing growth")
            expect(drill.locator("a")).to_have_count(4)
            drill.get_by_label("Cycle economy").select_option("MEX")
            expect(drill.locator("table")).to_have_count(0)
            drill.get_by_label("Calendar years").select_option("3")
            inspect.click()
            expect(drill).to_contain_text("Turned negative")
            with page.expect_download() as item:
                drill.get_by_role("button", name="Export cycle history").click()
            rows = item.value.path().read_text(encoding="utf-8-sig")
            self.assertIn("growth_contribution", rows)
            self.assertIn("MEX", rows)
            group.select_option("custom")
            expect(panel.locator("table")).to_have_count(0)
            panel.get_by_label("Economy codes").fill("CAN USA USA")
            run.click()
            expect(panel).to_contain_text("distinct G20")
            panel.get_by_label("Economy codes").fill("CAN USA")
            run.click()
            inspect.click()
            expect(drill).to_contain_text("Fewer than three")
            page.route("**/world-indicators.json", lambda r: r.fulfill(status=503))
            run.click()
            expect(panel).to_contain_text("data unavailable")
            expect(panel.locator("table")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
