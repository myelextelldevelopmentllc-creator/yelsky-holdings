"""Check the public Census partner table even when the optional WDI request fails."""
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


class USPartnerBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_partner_evidence(self):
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
            panel = page.locator("#country-edges")
            panel.get_by_text("Trade dependencies", exact=False).click()
            expect(panel.get_by_label("Trade JSON")).to_be_hidden()
            box = panel.locator("#us-census-goods")
            box.locator("summary").click()
            status = box.get_by_role("status")
            expect(status).to_contain_text("1–12 of 233 partners")
            expect(box.locator("tbody tr")).to_have_count(13)
            world = box.locator("tbody tr").first
            expect(world).to_contain_text("227,158.9")
            expect(world).to_contain_text("387,158.9")
            expect(world).to_contain_text("-159,999.9")
            box.get_by_role("button", name="Next partners").click()
            expect(status).to_contain_text("13–24 of 233 partners")
            box.get_by_role("button", name="Previous partners").click()
            expect(status).to_contain_text("1–12 of 233 partners")
            box.get_by_label("Order partners by").select_option("surplus")
            query = box.get_by_label("Find partner")
            query.fill("mEXico")
            expect(box.locator("tbody tr")).to_have_count(2)
            mexico = box.locator("tbody tr").nth(1)
            expect(mexico).to_contain_text("36,655.7")
            expect(mexico).to_contain_text("67,044.0")
            expect(mexico).to_contain_text("-30,388.3")
            expect(mexico).to_contain_text("-11,420.7")
            expect(mexico.locator("a")).to_have_attribute(
                "href", "https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf#page=57")
            box.get_by_label("Trade year").select_option("2025")
            expect(mexico).to_contain_text("29,523.7")
            expect(mexico).to_contain_text("Ex. 4a")
            expect(box).not_to_contain_text("Δ balance")
            box.get_by_label("Trade period").select_option("ytd")
            box.get_by_label("Trade year").select_option("2026")
            expect(mexico).to_contain_text("-214,407.3")
            day = box.get_by_label("Census publication cutoff")
            day.fill("2026-12-07")
            expect(status).to_contain_text("No eligible Census edition")
            expect(box.locator("table")).to_have_count(0)
            day.fill("2026-12-08")
            expect(mexico).to_contain_text("334,223.0")
            panel.get_by_text("Optional private partner evidence", exact=True).click()
            panel.get_by_label("Trade JSON").set_input_files(
                dict(name="invalid.json", mimeType="application/json", buffer=b"{"))
            expect(panel).to_contain_text("Choose a trade JSON file")
            expect(mexico).to_contain_text("334,223.0")
            query.fill("not an economy")
            expect(status).to_contain_text("No partner matches")
            expect(box.locator("tbody tr")).to_have_count(1)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
