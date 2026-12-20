"""Verify public patent records and optional private grants on desktop and mobile."""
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


class DisclosedPatentsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_patent_archive(self):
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
            page.goto(origin+"#investments")
            page.wait_for_function("window.yelskyReportReady === true")
            journal = page.locator("#investment-security")
            journal.select_option(label=journal.locator("option", has_text="AAPL").first.inner_text())
            saved = journal.input_value()
            panel = page.locator("#grant-review")
            panel.locator("summary").first.click()
            expect(panel.get_by_label("Utility grants JSON")).to_be_hidden()
            mode = panel.get_by_label("Patent source")
            issuer = panel.get_by_label("Filing issuer")
            date = panel.get_by_label("Evidence through")
            query = panel.get_by_label("Filter filed patents")
            issuer.select_option("0000874015")
            expect(panel).to_contain_text("32 distinct patent numbers")
            expect(panel.locator("tbody tr")).to_have_count(10)
            panel.get_by_text("Next references", exact=True).click()
            expect(panel.get_by_text("Previous references", exact=True)).to_be_visible()
            query.fill("9,157,082")
            expect(panel.locator("tbody tr")).to_have_count(2)
            query.fill("Qalsody")
            expect(panel).to_contain_text("Biogen")
            panel.get_by_label("Jurisdiction").select_option("Europe")
            expect(panel.locator("tbody tr")).to_have_count(1)
            expect(panel).to_contain_text("3126499")
            issuer.select_option("0001157601")
            expect(panel).not_to_contain_text("Biogen")
            expect(panel.locator("tbody tr")).to_have_count(6)
            expect(panel.locator("tbody a").first).to_have_attribute(
                "href", "https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7452882")
            expect(panel).to_contain_text("2026-09-12")
            date.fill("2026-11-02")
            expect(panel).not_to_contain_text("2026-11-03")
            date.fill("2026-11-03")
            expect(panel).to_contain_text("2026-11-03")
            expect(journal).to_have_value(saved)
            mode.select_option("local")
            expect(panel.get_by_label("Utility grants JSON")).to_be_visible()
            expect(panel.locator("a")).to_have_count(0)
            mode.select_option("archive")
            issuer.select_option("0000874015")
            journal.select_option(label=journal.locator("option", has_text="MSFT").first.inner_text())
            expect(panel.locator("a")).to_have_count(0)
            expect(issuer).to_have_value("")
            date.fill("2026-02-18")
            expect(panel).to_contain_text("No selected patent disclosures")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
