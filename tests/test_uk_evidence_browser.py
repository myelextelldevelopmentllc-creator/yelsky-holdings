"""Published Companies House records and charge filters without a device or CSV."""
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


class UKChargeReviewBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_official_public_filing_records(self):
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
        requests = []
        page.on("request", lambda request: requests.append(request.url) if "/uk-register" in request.url else None)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(origin) else route.abort())
        try:
            page.goto(origin+"#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            box = page.locator("#uk-published-registers")
            box.locator("summary").click()
            records = box.locator("table").last.locator("tbody tr")
            expect(records).to_have_count(6)
            expect(box).to_contain_text("2026-06-19")
            expect(box).to_contain_text("2026-12-20")
            expect(records.first.locator("a")).to_have_attribute(
                "href", "https://find-and-update.company-information.service.gov.uk/company/08375332/charges/kb0OgyOJTgoDd38i2bFgA1zUqeI")
            box.get_by_label("Delivered in").select_option("2014")
            expect(records).to_have_count(4)
            box.get_by_label("Charge provision").select_option("Fixed")
            expect(records).to_have_count(2)
            box.get_by_label("Company record").select_option("03070191")
            expect(box.get_by_label("Delivered in")).to_have_value("")
            expect(box.get_by_label("Charge provision")).to_have_value("")
            expect(records).to_have_count(2)
            expect(box.locator("table").first).to_contain_text("2026-07-07")
            expect(box).to_contain_text("two MR04 filings")
            expect(box.locator("a[href*='08375332']")).to_have_count(0)
            expect(box.locator("a[href$='/filing-history']")).to_have_attribute(
                "href", "https://find-and-update.company-information.service.gov.uk/company/03070191/filing-history")
            box.get_by_label("Delivered in").select_option("1997")
            box.get_by_label("Charge provision").select_option("Fixed")
            expect(box).to_contain_text("No charge matches both filters")
            expect(box.get_by_role("status")).to_contain_text("0 of 2")
            self.assertEqual(requests, [])
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
