"""Filed tender events and net proceeds without a local import."""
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


class PublicOfferBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_offer_timeline(self):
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
            expect(panel.get_by_label("Disclosure JSON")).to_be_hidden()
            box = panel.locator("#public-offer-receipts")
            box.locator("summary").click()
            transaction = box.get_by_label("Transaction", exact=True)
            through = box.get_by_label("Filed through")
            transaction.select_option("sigilon")
            expect(box.locator("tbody tr")).to_have_count(5)
            expect(box).to_contain_text("Sigilon reported completion")
            through.fill("2023-08-10")
            expect(box.locator("tbody tr")).to_have_count(4)
            expect(box).to_contain_text("1,718,493")
            expect(box).not_to_contain_text("Sigilon reported completion")
            box.get_by_role("button", name="Amendment 1").click()
            expect(box).to_contain_text("cover-page security identifier")
            box.get_by_label("Event type").select_option(label="Offer")
            expect(box.locator("tbody tr")).to_have_count(1)
            expect(box).to_contain_text("$14.92")
            expect(box).to_contain_text("$111.64")
            through.fill("2023-07-12")
            expect(box.locator("table, a")).to_have_count(0)
            through.fill("2024-03-17")
            transaction.select_option("sequans")
            expect(box).to_contain_text("terminating the tender offer")
            expect(box.locator("table")).not_to_contain_text("Sigilon")
            transaction.select_option("tenaya")
            expect(box.locator("tbody tr").last).to_contain_text("$46,500,000")
            expect(box.locator("table").last.locator("td").nth(2)).to_have_text("—")
            through.fill("2024-03-18")
            expect(box.locator("table").last.locator("td").nth(2)).to_have_text("$46,500,000")
            expect(box.locator("table").last.locator("td").last).to_have_text("$0")
            transaction.select_option("gvi")
            expect(box).to_contain_text("$15,850,000")
            expect(box).to_contain_text("$15,650,000")
            through.fill("2007-03-28")
            expect(box).not_to_contain_text("$15,650,000")
            box.get_by_label("Filed from").fill("2024-01-01")
            expect(box.locator("table, a")).to_have_count(0)
            expect(box).to_contain_text("Choose a valid filing range")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
