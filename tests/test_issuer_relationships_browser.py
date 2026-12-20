"""Check historical issuer relationships without local files."""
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


class IssuerEvidenceBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_record_switches(self):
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
            page.goto(origin+"#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#disclosure-pairs")
            panel.locator(":scope > summary").click()
            box = panel.locator("#issuer-relationships")
            box.locator("summary").click()
            expect(panel.get_by_label("Disclosure JSON")).to_be_hidden()
            issuer = box.get_by_label("Reporting issuer")
            kind = box.get_by_label("Relationship", exact=True)
            cutoff = box.get_by_label("Filed through")
            search = box.get_by_label("Name or jurisdiction")
            links = box.locator("a")
            expect(issuer).to_have_value("0000021344")
            expect(box.locator("tbody")).to_contain_text("PepsiCo")
            expect(box.locator('a[href*="000007747626000007"]')).to_have_count(1)
            cutoff.fill("2026-02-19")
            issuer.select_option("0000077476")
            expect(box).to_contain_text("No reciprocal filing")
            expect(box.locator('a[href*="000162828026010047"]')).to_have_count(0)
            issuer.select_option("0001045609")
            kind.select_option("subsidiaries")
            expect(box).to_contain_text("583 · +30")
            expect(box.locator("tbody tr")).to_have_count(70)
            search.fill("AMB Asia")
            expect(box.locator("tbody tr")).to_have_count(2)
            expect(box.locator("tbody").first).to_contain_text("110")
            kind.select_option("ventures")
            expect(search).to_have_value("")
            expect(box.locator("tbody tr")).to_have_count(10)
            expect(box).to_contain_text("10,263,233")
            search.fill("China AMC")
            expect(box.locator("tbody tr")).to_have_count(1)
            expect(box.locator("td").nth(1)).to_have_text("—")
            expect(box.locator("td").nth(3)).to_have_text("—")
            cutoff.fill("2026-02-12")
            expect(box.locator('a[href*="R17.htm"]')).to_have_count(0)
            issuer.select_option("0001490281")
            expect(box).to_contain_text("service since 2017")
            expect(box.locator("tbody tr")).to_have_count(3)
            cutoff.fill("2017-05-23")
            expect(box.locator("tbody tr")).to_have_count(2)
            expect(box.locator('a[href*="000149028118000018"]')).to_have_count(0)
            cutoff.fill("2017-05-22")
            expect(links).to_have_count(0)
            expect(box).to_contain_text("No relationship filings")
            cutoff.fill("")
            expect(links).to_have_count(0)
            expect(box).to_contain_text("Choose a filing cutoff")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
