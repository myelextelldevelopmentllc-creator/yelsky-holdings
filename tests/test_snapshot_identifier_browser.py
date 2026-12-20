"""Local issuer and ADS evidence on a generated report. No external requests."""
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


class SnapshotIdentifierBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_dated_identifier_review(self):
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
            desk = page.locator("#identifier-desk")
            desk.locator(":scope > summary").click()
            field = desk.get_by_label("SEC ticker or CIK")
            field.fill("CIK:320193")
            field.press("Enter")
            expect(desk).to_contain_text("1 listing match.")
            expect(desk.locator("tbody a")).to_have_attribute(
                "href", "https://www.sec.gov/edgar/browse/?CIK=0000320193")
            venue = desk.locator("tbody tr td").nth(2).inner_text()
            field.fill("aapl@" + venue)
            field.press("Enter")
            expect(desk).to_contain_text("1 listing match.")
            field.fill("aapl@different")
            expect(desk.locator("tbody a")).to_have_count(0)
            field.press("Enter")
            expect(desk).to_contain_text("No match")
            desk.get_by_role("button", name="ADXN · Depositary shares and ordinary shares").click()
            group = desk.locator("#ads-filing-review")
            expect(group).to_contain_text("SEC filings before 2026-12-20")
            expect(group).to_contain_text("SIX Swiss Exchange")
            expect(group).to_contain_text("6 → 120")
            expect(group.locator("a")).to_have_count(4)
            cutoff = group.get_by_label("ADS evidence known through")
            cutoff.fill("2026-05-14")
            expect(group.locator("a")).to_have_count(2)
            expect(group).not_to_contain_text("2020-01-29")
            cutoff.fill("2023-10-22")
            expect(group.locator("a")).to_have_count(0)
            expect(group).to_contain_text("No eligible ratio filing")
            cutoff.fill("2023-10-23")
            expect(group.locator("a")).to_have_count(2)
            page.evaluate("location.hash='desk'")
            expect(field).to_have_value("")
            expect(group.locator("a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
