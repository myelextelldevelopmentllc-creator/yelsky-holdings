"""Exercise the private return editor on a loopback Graphite report."""
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class ReturnEntryDesktop(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires the UI dependencies")
    def test_private_entry(self):
        from browser_financials import fixture

        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(tmp) / "report"
            fixture(root)
            handler = partial(QuietHandler, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    url = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check_width(browser, width, url)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check_width(self, browser, width, url):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.set_default_timeout(20000)
        page.goto(url + "#risk")
        panel = page.locator("#risk-history")
        fx = panel.get_by_role("button", name="EUR vs GBP · Jan–Feb 2025")
        fx.click()
        expect(panel).to_contain_text("39 historical returns")
        expect(panel).to_contain_text("released through 2025-03-03")
        expect(panel).to_contain_text("Weekdays without observations 2")
        expect(panel).to_contain_text("Peak 2025-01-24 · Trough 2025-02-03")
        expect(panel).to_contain_text("Unrecovered at series end")
        for name, value in [
            ("Cumulative return", "1.37%"), ("Benchmark return", "1.74%"),
            ("Return difference", "-0.36 pp"), ("Maximum drawdown", "-2.26%"),
            ("Sharpe", "1.057"), ("Sortino", "1.709"), ("Beta", "0.934"),
            ("Correlation", "0.877"), ("Annual tracking error", "4.21%"),
        ]:
            expect(panel.get_by_role("row").filter(has=page.get_by_text(name, exact=True))).to_contain_text(value)
        horizon = panel.get_by_label("Loss horizon in sessions")
        losses = panel.locator("#historical-loss")
        expect(horizon).to_have_value("1")
        expect(losses).to_contain_text("39 observations")
        for h, count, v95, e95, worst, mass in [
            ("5", 35, "1.81%", "1.95%", "2.05%", "1.75"),
            ("10", 30, "1.72%", "1.75%", "1.77%", "1.50"),
            ("21", 19, "0.16%", "0.16%", "0.16%", "0.95"),
        ]:
            horizon.select_option(h)
            expect(losses).to_contain_text(f"{count} overlapping windows")
            expect(losses.locator("tbody tr").first.locator("td")).to_have_text(["95%", v95, e95, mass])
            expect(losses.locator("tbody tr").last).to_contain_text(worst)
            expect(losses).to_contain_text("Below one window")
        receipts = panel.locator("#risk-fx-sources")
        receipts.locator("summary").click()
        expect(receipts.locator("tbody tr")).to_have_count(43)
        expect(receipts.locator("tbody tr").last.locator("td")).to_have_text(
            ["2025-02-28", "1.0402", "1.2591", "2025-03-03"])
        expect(receipts.locator("a").last).to_have_attribute(
            "href", "https://www.federalreserve.gov/releases/h10/20250303/")
        expect(receipts.get_by_text("ND", exact=True)).to_have_count(6)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        panel.get_by_text("Enter or paste history", exact=True).click()
        expect(receipts).to_have_count(1)
        panel.get_by_label("Return input format").select_option("values")
        editor = panel.get_by_label("Private risk observations")
        levels = "\n".join(f"2026-01-{i+1:02d}\t{[100,160,124][i] if i<3 else 124}"
                           f"\t{[0,50,-20][i] if i<3 else 0}\t{100+i}" for i in range(31))
        editor.fill(levels)
        expect(receipts).to_have_count(0)
        expect(panel).not_to_contain_text("39 historical returns")
        apply = panel.get_by_role("button", name="Apply observations")
        apply.click()
        expect(panel).to_contain_text("30 local session returns")
        expect(horizon).to_have_value("1")
        expect(panel).to_contain_text("Annual tracking error")
        expect(panel.get_by_role("row").filter(has_text="Cumulative return")).to_contain_text("-1.00%")
        expect(panel.locator("#risk-drawdown svg")).to_be_visible()
        editor.fill(levels.replace("160\t50", "160\t160"))
        expect(panel.locator("table")).to_have_count(0)
        apply.click()
        expect(panel).to_contain_text("must be positive")
        data = "\n".join(f"2026-01-{i+1:02d},0.25" for i in range(30))
        panel.get_by_label("Return input format").select_option("returns")
        editor.fill(data)
        apply.click()
        expect(panel).to_contain_text("Entered returns")
        panel.locator("#risk-import").set_input_files(
            {"name": "risk.csv", "mimeType": "text/csv", "buffer": ("date,return_pct\n"+data).encode()})
        expect(panel).to_contain_text("CSV · 2026-01-01")
        expect(editor).to_have_value("")
        panel.get_by_text("Enter or paste history", exact=True).click()
        editor.fill(data)
        self.assertEqual(panel.locator("#risk-import").evaluate("e => e.files.length"), 0)
        panel.get_by_role("button", name="Clear returns", exact=True).click()
        expect(editor).to_have_value("")
        expect(panel.locator("table,svg")).to_have_count(0)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        self.assertFalse(errors)
        weekly = "\n".join(f"{date(2025, 1, 1) + timedelta(days=i*7)},0.2,0.1" for i in range(30))
        editor.fill(weekly)
        apply.click()
        expect(panel).to_contain_text("Irregular dates")
        expect(horizon).to_have_count(0)
        expect(losses).to_have_count(0)
        expect(panel).to_contain_text("7 calendar days")
        expect(panel).not_to_contain_text("Annualized volatility")
        expect(panel.locator("#rolling-risk,#hedge-candidates")).to_have_count(0)
        expect(panel.locator("#risk-drawdown svg")).to_be_visible()
        fx.click()
        expect(panel).to_contain_text("39 historical returns")
        expect(panel).not_to_contain_text("Irregular dates")
        expect(editor).to_have_value(weekly)
        panel.get_by_role("button", name="Clear returns", exact=True).click()
        expect(panel.locator("#risk-fx-sources,table,svg")).to_have_count(0)
        expect(editor).to_have_value("")
        self.assertFalse(errors)
        print(width, "Compounded loss horizons, fractional tail weights and reset passed", flush=True)
        print(width, "H.10 source, benchmark, dated drawdown and sparse-risk isolation passed", flush=True)
        print(width, "private risk entry, closing flows, benchmark and CSV isolation passed", flush=True)
        page.close()
