"""Debt search and annual leverage agree on contradictory embedded sources."""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from test_command_desktop import Quiet, sync_playwright


class PublishedDebtReceipts(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_directory(self):
        from browser_financials import fixture
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(tmp) / "report"
            fixture(root)
            chunk = root / "index-data/chunk-0000.json"
            packet = json.loads(chunk.read_text())
            sample = next(r for r in packet["rows"] if r["ticker"] == "MSFT")
            # MSFT FY26 measurements. Others are explicit adverse controls.
            proof = {"filed": "2026-07-29", "accession": "0001193125-26-323660"}
            sample.update(period_end="2026-06-30",
                          metrics={"debt_current": 9227000000, "debt_noncurrent": 31067000000,
                                   "equity": 442387000000},
                          evidence={k: dict(proof, tag=v) for k, v in
                                    [("debt_current", "LongTermDebtCurrent"),
                                     ("debt_noncurrent", "LongTermDebtNoncurrent"),
                                     ("equity", "StockholdersEquity")]})
            for ticker, number, key in [("NEG", 1, None), ("DEBT", 2, "debt_current"),
                                         ("EQUITY", 3, "equity")]:
                row = json.loads(json.dumps(sample))
                row.update(ticker=ticker, name=ticker, cik=f"{number:010d}")
                if key:
                    row["evidence"][key]["accession"] = "0001193125-26-436133"
                else:
                    row["metrics"]["debt_current"] = -1
                packet["rows"].append(row)
            # Regenerate the loopback manifest with the three extra controls.
            html = root / "index.html"
            before, body = html.read_text().split("const report=", 1)
            report, rest = body.split(";\nconst $", 1)
            manifest = json.loads(report)
            self.assertEqual(len(manifest["row_chunks"]), 1)
            manifest["row_count"] = manifest["row_chunks"][0]["count"] = len(packet["rows"])
            html.write_text(before+"const report="+json.dumps(manifest)+";\nconst $"+rest)
            chunk.write_text(json.dumps(packet))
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
            page.goto(origin+"#models")
            expect(page.locator("#debt-directory")).to_be_visible(timeout=30000)
            panel = page.locator("#debt-directory")
            panel.locator("summary").first.click()
            search = panel.get_by_label("SEC debt ticker or CIK")
            for ticker, total, ratio in [
                    ("MSFT", "40,294,000,000", "0.09×"), ("NEG", "—", "—"),
                    ("DEBT", "—", "—"), ("EQUITY", "40,294,000,000", "—"),
                    ("789019", "40,294,000,000", "0.09×")]:
                search.fill(ticker)
                search.press("Enter")
                expect(panel).to_contain_text(f"Long-term debt USD {total} · Debt / equity {ratio}")
                if ticker == "MSFT":
                    expect(panel.locator('#filed-debt + p + div a[href*="/789019/000119312526323660/"]')).to_have_count(3)
                elif ticker != "789019":
                    expect(panel.locator('a[href*="/789019/"]')).to_have_count(0)
            search.fill("NONE")
            search.press("Enter")
            expect(panel).to_contain_text("No issuer found")
            expect(panel).not_to_contain_text("40,294,000,000")
            self.assertFalse(errors)
        finally:
            page.close()
