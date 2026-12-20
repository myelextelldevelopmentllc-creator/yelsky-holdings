"""Use dated public currency releases in the Economy workspace without a provider connection."""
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


class ReferenceFxBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_dated_cross_rates(self):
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
            box = page.locator("#official-series #official-fx-reference")
            box.locator("summary").first.click()
            source = box.get_by_label("Official FX observation")
            status = box.get_by_role("status")
            base = box.get_by_label("FX base currency")
            quote = box.get_by_label("FX quote currency")
            output = box.locator("#official-fx-result")
            cutoff = box.get_by_label("FX release cutoff")
            expect(source.locator("option")).to_have_count(66)
            expect(status).to_contain_text("Published · 1.0704 USD per EUR")
            expect(output.get_by_text("Open dated release", exact=False)).to_have_attribute(
                "href", "https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2026/12/20261218.pdf")
            source.select_option("H10-2026-12-11")
            expect(output).to_contain_text("observation 2026-12-11 · release 2026-12-14")
            expect(status).to_contain_text("1.0790 USD per EUR")
            output.get_by_text("Published rates", exact=False).click()
            expect(output.locator("tbody").first).to_contain_text("161.3300")
            expect(output.locator("tbody").first).to_contain_text("JPY per USD")
            quote.select_option("CAD")
            expect(status).to_contain_text("Derived cross · 1.5499835 CAD per EUR")
            expect(output).to_contain_text("1.4365 ÷ (1 ÷ 1.0790)")
            box.get_by_role("button", name="Reverse pair", exact=True).click()
            expect(base).to_have_value("CAD")
            expect(quote).to_have_value("EUR")
            expect(status).to_contain_text("EUR per CAD")
            base.select_option("EUR")
            expect(status).to_contain_text("Choose two different currencies")
            base.select_option("USD")
            expect(status).to_contain_text("Reciprocal")
            source.select_option("H10-2026-11-26")
            expect(status).to_contain_text("No published rate")
            expect(output).not_to_contain_text("1.0790")
            source.select_option("H10-2026-12-11")
            cutoff.fill("2026-12-13")
            expect(source).to_have_value("H10-2026-12-04")
            expect(output).not_to_contain_text("2026-12-11")
            cutoff.fill("2026-09-20")
            expect(status).to_contain_text("No reference edition")
            expect(source).to_be_disabled()
            expect(output.locator("table, a")).to_have_count(0)
            cutoff.fill("2026-12-14")
            expect(source).to_have_value("H10-2026-12-11")
            expect(status).to_contain_text("1.0790 USD per EUR")
            cutoff.fill("2027-01-01")
            expect(source).to_be_disabled()
            expect(output.locator("table, a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
