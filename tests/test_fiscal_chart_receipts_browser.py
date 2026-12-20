"""Check receipt isolation in a generated SEC site with controlled annual facts."""
import csv
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from test_command_desktop import Quiet, sync_playwright


class FiscalChartReceipts(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_chart_receipts(self):
        from browser_financials import fixture
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(tmp) / "report"
            fixture(root)
            # Controlled amounts on the fixture's actual period ends, including
            # a loss and an amount calculated from incompatible accessions.
            path = root / "index-financials/0000320193.json"
            packet = json.loads(path.read_text())
            for index, period in enumerate(packet["history"]):
                year = int(period["period_end"][:4])
                cash = (index - 2) * 100
                period["values"].update(operating_cash=cash, capex=5, free_cash_flow=cash-5)
                common = {"filed": f"{year}-11-01", "accession": f"0000320193-{year%100:02d}-000001"}
                period["evidence"].update(
                    operating_cash=dict(common, tag="NetCashProvidedByUsedInOperatingActivities"),
                    capex=dict(common, tag="PaymentsToAcquirePropertyPlantAndEquipment"))
                if index == 2:
                    # A wrong unit cannot contribute to GP, but cash remains.
                    period["evidence"]["capex"]["unit"] = "shares"
                if index == 1:
                    period["evidence"]["capex"]["accession"] = f"0000320193-{year%100:02d}-000002"
            self.year = packet["history"][1]["period_end"]
            self.bad_unit = packet["history"][2]["period_end"]
            self.allowed = {i["period_end"]: i["values"]["free_cash_flow"]
                            for j, i in enumerate(packet["history"]) if j not in (1, 2)}
            path.write_text(json.dumps(packet))
            handler = partial(Quiet, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (1440, 390, 1280, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        from playwright.sync_api import expect
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        try:
            page.goto(origin+"#terminal")
            page.wait_for_function("window.yelskyReportReady === true", timeout=30000)
            page.locator(".security-picker > summary").click()
            page.locator("#terminal-search").fill("AAPL")
            page.locator("#terminal-search-results button").first.click()
            page.locator('[data-terminal-tab="snapshot"]').click()
            page.get_by_role("button", name="Load financial history", exact=True).click()
            plot = page.locator("#terminal-chart")
            expect(plot.locator("svg").first).to_be_visible(timeout=25000)
            metric = page.locator("#terminal-financial-metric")
            metric.select_option("free_cash_flow")
            plot.locator("summary").click()
            expect(plot.locator("tbody tr")).to_have_count(len(self.allowed))
            expect(plot).not_to_contain_text(self.year)
            with page.expect_download() as download:
                plot.get_by_role("button", name="Download chart CSV").click()
            with download.value.path().open(encoding="utf-8-sig") as f:
                values = {r["date"]: float(r["value"]) for r in csv.DictReader(f)}
            self.assertEqual(values, self.allowed)
            metric.select_option("capex")
            expect(plot).to_contain_text(self.year)
            expect(plot).not_to_contain_text(self.bad_unit)
            metric.select_option("operating_cash")
            expect(plot).to_contain_text(self.bad_unit)
            expect(plot).to_contain_text(self.year)
            self.assertFalse(errors)
        finally:
            page.close()
