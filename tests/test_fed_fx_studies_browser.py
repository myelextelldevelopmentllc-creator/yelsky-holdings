"""Published H.10 columns, indicator windows, cutoff changes and CSV on loopback."""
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


class FedFxStudiesBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_fed_fx_studies(self):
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
            panel = box.locator("#fed-fx-studies")
            expect(panel).to_have_count(0)
            source.select_option("H10-2026-12-11")
            panel.locator("summary").click()
            expect(panel).to_contain_text("62 observed · 3 ND")
            expect(panel.locator("tbody tr")).to_have_count(65)
            first = panel.locator("tbody tr").first
            expect(first).to_contain_text("1.08720714")
            expect(first.locator("a")).to_have_attribute(
                "href", "https://www.federalreserve.gov/releases/h10/20261214/")
            save = panel.get_by_role("button", name="Export H.10 studies")
            with page.expect_download() as pending:
                save.click()
            download = pending.value
            self.assertEqual(download.suggested_filename, "h10-EUR-USD-2026-12-11.csv")
            exported = download.path().read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(exported), 66)
            self.assertIn('"1.0790"', exported[-1])
            period = panel.get_by_label("FX study window")
            period.fill("61")
            expect(panel.locator("table")).to_have_count(0)
            expect(save).to_be_disabled()
            period.fill("2")
            expect(first.locator("td").nth(2)).to_have_text("1.07975")
            expect(save).to_be_enabled()
            box.get_by_label("FX quote currency").select_option("JPY")
            panel.locator("summary").click()
            expect(panel).to_contain_text("JPY per EUR")
            cutoff = box.get_by_label("FX release cutoff")
            cutoff.fill("2026-12-13")
            expect(source).to_have_value("H10-2026-12-04")
            panel.locator("summary").click()
            expect(panel.locator("tbody tr")).to_have_count(60)
            expect(panel).not_to_contain_text("2026-12-11")
            cutoff.fill("2026-09-20")
            expect(panel).to_have_count(0)
            expect(box.locator("a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
