"""Check actual filed issuer tables in a built report over loopback."""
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


class EquityValueBridgeBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_equity_value_bridge(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        # Corrupt only the archived input. Leave the published reference keys intact.
        html = (folder / "index.html").read_text(encoding="utf-8")
        before, tail = html.split("const report=", 1)
        payload, after = tail.split(";\nconst $", 1)
        altered = json.loads(payload)
        latest = next(f for f in altered["issuer_capitalization"] if f["ticker"] == "DOC")["rows"][-1]
        self.assertEqual(latest["filed"], "2026-11-02")
        latest["filed"] = "2026-11-01"
        packet = json.dumps(altered, separators=(",", ":")).replace("<", "\\u003c")
        (folder / "backdated.html").write_text(before + "const report=" + packet + ";\nconst $" + after,
                                              encoding="utf-8")
        altered = json.loads(payload)
        realty = next(f for f in altered["issuer_capitalization"] if f["ticker"] == "O")
        realty["rows"][-1]["debtNetLabel"] = True
        packet = json.dumps(altered, separators=(",", ":")).replace("<", "\\u003c")
        (folder / "mislabeled.html").write_text(before + "const report=" + packet + ";\nconst $" + after,
                                               encoding="utf-8")
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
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
            panel = page.locator("#dated-value-bridge")
            panel.locator("summary").click()
            issuer = panel.get_by_label("Capitalization issuer")
            date = panel.get_by_label("Filed before")
            measure = panel.get_by_label("History measure")
            issuer.select_option("0000726728")
            expect(panel).to_contain_text("Realty Income Corporation")
            expect(panel).to_contain_text("7 filings")
            expect(panel.locator("tbody").first.locator("tr")).to_have_count(7)
            expect(panel).to_contain_text("51,637.300")
            expect(panel).to_contain_text("83,431.000")
            expect(panel).to_contain_text("-7,247.90732")
            measure.select_option("enterprise")
            expect(panel.locator("table").first).to_contain_text("Reported EV")
            panel.get_by_label("Inspect capitalization period").select_option("2026-06-30")
            expect(panel).to_contain_text("89,423.800")
            expect(panel).to_contain_text("89,424.000")
            expect(panel.get_by_text("Exhibit 99.2", exact=False)).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/726728/000072672826000044/realtyincomeq22026supple.htm")
            date.fill("2026-08-05")
            expect(panel).to_contain_text("5 filings")
            expect(panel.locator("a[href*='000072672826000044']")).to_have_count(0)
            date.fill("2026-12-20")
            issuer.select_option("0000765880")
            expect(panel).to_contain_text("3 filings")
            expect(panel).to_contain_text("23,650.152")
            expect(panel).to_contain_text("No separate cash deduction")
            expect(panel.locator("a[href*='/data/726728/']")).to_have_count(0)
            expect(panel.get_by_text("Exhibit 99.2", exact=False)).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/765880/000162828026068878/ex99209302026.pdf#page=11")
            date.fill("2025-05-05")
            expect(panel).to_contain_text("No eligible filing")
            expect(panel.locator("table, a")).to_have_count(0)
            date.fill("2026-12-20")
            issuer.select_option("0000726728")
            expect(panel).to_contain_text("7 filings")
            for ticker, cik in [("AAPL", "0000320193"), ("MSFT", "0000789019")]:
                page.get_by_role("searchbox", name="Find company for financial model").fill(ticker)
                page.get_by_role("button", name="Open model", exact=True).click()
                expect(panel).not_to_have_attribute("open", "")
                panel.locator("summary").click()
                expect(panel.get_by_role("status")).to_contain_text(cik)
                expect(panel.locator("a")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            for document, cutoff in [("backdated", "2026-11-02"), ("mislabeled", "2026-12-20")]:
                page.goto(origin + document + ".html#models")
                page.wait_for_function("window.yelskyReportReady === true")
                panel.locator("summary").click()
                date.fill(cutoff)
                expect(panel.get_by_role("status")).to_contain_text("failed validation")
                expect(panel.locator("table, a")).to_have_count(0)
                expect(issuer).to_be_disabled()
                expect(measure).to_be_disabled()
            self.assertEqual(errors, [])
        finally:
            page.close()
