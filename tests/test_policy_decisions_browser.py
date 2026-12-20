"""Exercise the dated policy comparison on a loopback Graphite report."""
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


class PolicyDecisionsDesktop(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires the UI dependencies")
    def test_policy_decisions(self):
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
        page.route("**/series", lambda r: r.fulfill(status=503, body=""))
        page.set_default_timeout(20000)
        page.goto(url + "#desk")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        host = page.locator("#official-series")
        expect(host).to_contain_text("Indicator refresh unavailable")
        panel = host.locator("#policy-decisions")
        panel.locator("summary").click()
        rows = panel.locator("tbody tr")
        expect(rows).to_have_count(24)
        expect(panel).to_contain_text("Federal Reserve · 8 decisions · -75 bp net")
        expect(panel).to_contain_text("ECB · 8 decisions · -100 bp net")
        expect(panel).to_contain_text("Bank of England · 8 decisions · -100 bp net")
        bank = panel.get_by_label("Central bank", exact=True)
        start = panel.get_by_label("Announced from")
        end = panel.get_by_label("Announced through")
        bank.select_option("Federal Reserve")
        expect(rows).to_have_count(8)
        expect(rows.first).to_contain_text("3.50–3.75")
        expect(rows.first.get_by_text("Implementation", exact=True)).to_have_attribute(
            "href", "https://www.federalreserve.gov/newsevents/pressreleases/monetary20251210a1.htm")
        end.fill("2025-06-18")
        start.fill("2025-06-18")
        expect(rows).to_have_count(1)
        expect(rows).to_contain_text("Hold · 0")
        expect(rows).to_contain_text("2025-06-20")
        bank.select_option("Bank of England")
        expect(rows).to_have_count(0)
        expect(panel).to_contain_text("No decision in this period")
        expect(panel).not_to_contain_text("0 bp net")
        end.fill("2025-06-19")
        expect(rows).to_have_count(1)
        expect(rows.locator("td").nth(1)).to_have_text("2025-06-18")
        expect(rows.locator("td").nth(2)).to_have_text("2025-06-19")
        expect(rows.locator("td").nth(3)).to_have_text("Unspecified")
        start.fill("2025-05-01")
        end.fill("2025-05-31")
        expect(rows.locator("td").nth(3)).to_have_text("2025-05-08")
        expect(rows.get_by_text("Bank Rate history", exact=True)).to_have_attribute(
            "href", "https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp")
        end.fill("2025-06-05")
        start.fill("2025-06-18")
        expect(panel).to_contain_text("Choose 2025 announcement dates")
        expect(panel.locator("a, table")).to_have_count(0)
        bank.select_option("ECB")
        start.fill("2025-06-01")
        expect(rows).to_have_count(1)
        expect(rows).to_contain_text("Cut · -25")
        expect(rows.locator("a")).to_have_attribute(
            "href", "https://www.ecb.europa.eu/press/pr/date/2025/html/ecb.mp250605~3b5f67d007.en.html")
        host.locator("#load-series").click()
        expect(host).to_contain_text("Indicator refresh unavailable")
        expect(rows).to_have_count(1)
        balances = host.locator("#central-bank-liquidity")
        balances.locator("summary").click()
        system = balances.get_by_label("Banking system")
        before = balances.get_by_label("Published before")
        first = balances.get_by_label("First balance date")
        last = balances.get_by_label("Last balance date")
        expect(before).to_have_value("2026-11-17")
        expect(first.locator("option")).to_have_count(3)
        expect(last).to_have_value("2026-11-11")
        expect(balances.locator("tbody tr")).to_have_count(4)
        expect(balances).to_contain_text("USD millions")
        expect(balances).to_contain_text("2,969,977")
        expect(balances).to_contain_text("+74,741")
        expect(balances.locator("a").last).to_have_attribute(
            "href", "https://www.federalreserve.gov/releases/h41/20261112/")
        first.select_option("2026-11-04")
        expect(balances).to_contain_text("+7,173")
        last.select_option("2026-10-28")
        expect(balances.locator("a, table")).to_have_count(0)
        expect(balances).to_contain_text("chronological order")
        system.select_option("Eurosystem")
        expect(balances).to_contain_text("EUR millions")
        expect(last).to_have_value("2026-11-06")
        expect(balances).to_contain_text("-21,810")
        expect(balances).to_contain_text("370,074")
        expect(balances).not_to_contain_text("Primary credit")
        expect(balances.locator("a").last).to_have_attribute(
            "href", "https://www.ecb.europa.eu/press/annual-reports-financial-statements/wfs/2026/html/ecb.fst261110.en.html")
        expect(balances.locator("a").last).to_contain_text("published 2026-11-10")
        before.fill("2026-11-10")
        expect(last).to_have_value("2026-10-30")
        expect(balances.locator("a")).to_have_count(2)
        expect(balances).not_to_contain_text("370,074")
        before.fill("2026-11-03")
        expect(first).to_be_disabled()
        expect(balances.locator("a")).to_have_count(1)
        expect(balances.locator("th")).to_have_count(2)
        expect(balances).to_contain_text("One statement")
        before.fill("2026-10-27")
        expect(balances).to_contain_text("No archived statement")
        expect(balances.locator("table, a")).to_have_count(0)
        expect(first.locator("option")).to_have_count(0)
        before.fill("2026-11-18")
        expect(balances).to_contain_text("no later than the report date")
        expect(balances.locator("table, a")).to_have_count(0)
        before.fill("2026-11-17")
        expect(first).to_be_enabled()
        expect(balances.locator("a")).to_have_count(2)
        print(width, "Liquidity stocks, publication dates, source switching and empty history passed", flush=True)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertFalse(errors)
        print(width, "Policy decisions, dates, holds, missing month and feed failure passed", flush=True)
        page.close()
