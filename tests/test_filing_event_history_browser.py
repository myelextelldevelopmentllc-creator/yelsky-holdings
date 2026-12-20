"""Navigate filed events and compare original, corrected and supplemented records."""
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


class FilingEventsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_filing_dates_and_amendments(self):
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
            page.goto(origin+"#brain")
            page.wait_for_function("window.yelskyReportReady === true")
            box = page.locator("#filed-event-timeline")
            box.locator("summary").click()
            issuer = box.get_by_label("Reporting company")
            event = box.get_by_label("Event type")
            start = box.get_by_label("Filed from")
            end = box.get_by_label("Filed through")
            rows = box.locator("tbody tr")
            expect(rows).to_have_count(11)
            issuer.select_option("0001840439")
            expect(rows).to_have_count(2)
            expect(box).to_contain_text("Chief Financial Officer")
            expect(rows.first).to_contain_text("Superseded")
            start.fill("2021-07-12")
            expect(rows).to_have_count(1)
            expect(box).to_contain_text("Earlier wording")
            end.fill("2021-07-11")
            expect(box).to_contain_text("ordered filing range")
            expect(box.locator("a")).to_have_count(0)
            start.fill("")
            expect(rows).to_have_count(1)
            expect(box).not_to_contain_text("Superseded")
            expect(box.locator('a[href*="000119312521213137"]')).to_have_count(0)
            end.fill("2026-12-20")
            issuer.select_option("0000870826")
            event.select_option("Management")
            expect(rows).to_have_count(1)
            expect(box).to_contain_text("James Alt")
            expect(box).to_contain_text("Plan effective date undetermined")
            event.select_option("Chapter 11")
            expect(rows).to_have_count(3)
            box.get_by_role("button", name="Revised plan", exact=True).click()
            expect(box).to_contain_text("narrows debtor releases")
            issuer.select_option("0001802749")
            expect(rows).to_have_count(1)
            expect(box).to_contain_text("Receiver requested")
            expect(box).to_contain_text("Appointment is unconfirmed")
            issuer.select_option("0000711377")
            expect(rows).to_have_count(2)
            expect(box).to_contain_text("Committee assignments")
            expect(box).not_to_contain_text("Superseded")
            page.locator("#brain-query").fill("Who was Biomea CFO?")
            result = page.locator("#brain-results")
            expect(result.locator("article")).to_have_count(1)
            expect(result).to_contain_text("Title correction")
            page.locator("#brain-search-before").fill("2021-07-12")
            expect(result).to_contain_text("Insufficient dated evidence")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
