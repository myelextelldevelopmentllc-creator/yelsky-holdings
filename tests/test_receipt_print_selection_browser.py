"""Public comparison exports contain only the selected lines and eligible evidence."""
import csv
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


class ReceiptPrintSelectionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_filtered_output(self):
        from browser_financials import chart_accessions
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        chart_accessions(case.db)
        # December includes a separate amendment of September revenue.
        case.db.execute("UPDATE financial_facts SET accession='0000320193-26-900002' "
                        "WHERE accession='future-amendment'")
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
            page.goto(origin+"#models")
            page.wait_for_function("window.yelskyReportReady === true")
            from openpyxl import load_workbook
            page.get_by_role("searchbox", name="Find company for financial model").fill("AAPL")
            page.get_by_role("button", name="Open model", exact=True).click()
            tab = page.get_by_role("tab", name="Extended research")
            if not page.locator("#annual-receipts").count() and tab.count():
                tab.click()
            annual = page.locator("#annual-receipts")
            annual.locator("summary").first.click()
            annual.get_by_label("Compare prior year").check()
            query = annual.get_by_label("Filter comparison lines")
            query.fill("revenue")
            annual.get_by_label("Comparison scope").select_option("changes")
            expect(annual.locator("tbody tr")).to_have_count(1)
            with page.expect_download() as result:
                annual.get_by_text("Comparison CSV").click()
            with result.value.path().open(newline="", encoding="utf-8") as f:
                rows = list(csv.reader(f))
            self.assertEqual(rows[1][2], "revenue")
            self.assertEqual(rows[2], [])
            self.assertEqual(len(rows[4:]), 2)
            receipts = list(map(",".join, rows[4:]))
            for accession, date in [("0000320193-25-900001", "2025-11-01"),
                                    ("0000320193-26-900002", "2026-12-01")]:
                self.assertTrue(any(accession in receipt and date in receipt for receipt in receipts))
            with page.expect_download() as sheet:
                annual.get_by_text("Comparison XLSX").click()
            with sheet.value.path().open("rb") as f:
                book = load_workbook(f)
                self.assertEqual(book.worksheets[0]["C7"].value, rows[1][2])
                self.assertEqual(book.worksheets[1]["C8"].value, rows[5][2])
            page.evaluate("""() => {
                const open=window.open.bind(window);
                window.open=(...args)=>{
                    const popup=open(...args);
                    popup.print=()=>{popup.document.body.dataset.ready="yes";};
                    return popup;
                };
                document.body.append("PRIVATE_SENTINEL");
            }""")
            printer = annual.get_by_role("button", name="Print comparison / PDF")
            with page.expect_popup() as info:
                printer.click()
            popup = info.value
            expect(popup.locator("body")).to_have_attribute("data-ready", "yes")
            expect(popup.locator("tbody tr")).to_have_count(3)
            expect(popup.locator("body")).to_contain_text(rows[4][-1])
            expect(popup.locator("body")).not_to_contain_text("PRIVATE_SENTINEL")
            popup.close()
            page.evaluate("window.open = () => null")
            printer.click()
            expect(annual).to_contain_text("Print window blocked")
            query.fill("no such tag")
            expect(printer).to_have_count(0)
            expect(annual.locator("table")).to_have_count(0)
            annual.get_by_text("Reset comparison", exact=True).click()
            expect(query).to_be_focused()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
