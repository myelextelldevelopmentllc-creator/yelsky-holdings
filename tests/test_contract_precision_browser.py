"""Check contract totals and evidence scopes in a generated report."""
import json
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


class ContractPrecisionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_precision(self):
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
            page.goto(origin+"#exposure")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#contract-scope")
            panel.locator(":scope > summary").click()
            panel.locator("#contract-cik").fill("0000320193")
            attrs = dict(cik="0000320193", party="Fixture", direction="purchase", known="2025-01-03",
                         status="confirmed", reviewer="Test", reviewed="2025-01-04", currency="USD",
                         start="2025-01-01", end="2027-01-01", basis="Confirmed total",
                         citation="Fixture only", url="https://example.invalid/terms")
            rows = [dict(attrs, id=str(i), country=country, value=value)
                    for i, (country, value) in enumerate([("US", .1), ("US", .2), ("CA", .3), ("FR", .1)])]

            def check_file():
                panel.locator("#contract-file").set_input_files({
                    "name": "fixture.json", "mimeType": "application/json", "buffer": json.dumps(rows).encode()})
                panel.locator("#contract-run").click()

            result = panel.locator("#contract-results")
            check_file()
            expect(result).to_contain_text("42.86%")
            expect(result).to_contain_text("Rank")
            expect(result).to_contain_text("Confirmed total")
            first = result.locator("table").first
            expect(first.locator("tr").filter(has_text="Group · FR").locator("td").nth(-2)).to_have_text("3")
            rows[0]["basis"] = "Option"
            check_file()
            expect(result).to_contain_text("consistent valuation basis")
            expect(result.locator("table")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
