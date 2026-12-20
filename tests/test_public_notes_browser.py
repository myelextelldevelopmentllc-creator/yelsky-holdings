"""Selected public annual disclosures from a generated site, without a file chooser."""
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


class PublishedNotes(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_selected_public_filings(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17", external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("filechooser", lambda _: errors.append("unexpected file input"))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.goto(origin + "#models")
        desk = page.locator("#public-filing-desk")
        panel = desk.locator("#annual-filing-notes")
        before = desk.get_by_label("Filed before")
        control = panel.get_by_label("Annual note view")

        def select(symbol):
            page.get_by_role("searchbox", name="Find company for financial model").fill(symbol)
            page.get_by_role("button", name="Open model", exact=True).first.click()
            page.get_by_role("tab", name="Extended research").click()
            expect(desk).to_contain_text(symbol + " · SEC snapshot")
            panel.locator("summary").click()

        select("AAPL")
        expect(panel).to_contain_text("198,083")
        expect(panel).to_contain_text("478,834")
        control.select_option("Geographic revenue")
        expect(panel).to_contain_text("Hong Kong and Taiwan")
        expect(panel).to_contain_text("167,746")
        control.select_option("Products and services")
        expect(panel).to_contain_text("254,098")
        expect(panel.locator("a").first).to_have_attribute(
            "href", "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm")
        control.select_option("Stock compensation")
        expect(panel).to_contain_text("13,789")
        control.select_option("Debt maturities")
        expect(panel).to_contain_text("78,678")
        before.fill("2026-11-03")
        expect(panel).to_have_count(0)
        before.fill("2026-11-04")
        expect(panel).to_have_count(1)
        select("MSFT")
        expect(panel).to_contain_text("Intelligent Cloud")
        expect(panel).not_to_contain_text("Greater China")
        expect(panel.locator('a[href*="/320193/"]')).to_have_count(0)
        control.select_option("Products and services")
        expect(panel).to_contain_text("129,425")
        control.select_option("Debt maturities")
        expect(panel).to_contain_text("46,136")
        expect(panel.locator("tr").filter(has_text="FY 2028").locator("td").nth(1)).to_have_text("0")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        before.fill("2026-07-29")
        expect(panel).to_have_count(0)
        self.assertFalse(errors, errors)
        page.close()
