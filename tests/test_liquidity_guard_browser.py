"""Exercise visible Scan outputs across good, malformed and corrected annual responses."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

from test_annual_cash_desktop import Quiet, replay, sync_playwright

if sync_playwright:
    from playwright.sync_api import expect


class LiquidityBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_current_balances(self):
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            replay(Path(tmp))
            handler = partial(Quiet, directory=tmp)
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (1440, 390, 1280, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, origin, width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page.goto(origin + "#universe")
        panel = page.locator("#annual-diagnostics")
        panel.locator("summary").first.click()
        panel.get_by_label("Ticker or CIK").fill("MSFT")
        panel.get_by_label("SEC issuer").select_option(index=1)

        def packet(route):
            response = route.fetch()
            data = response.json()
            current = data["history"][0]
            current["values"].update(current_assets=assets, current_liabilities=liabilities)
            # A changed value without a changed receipt is a different control
            # from a signed balance reported on a valid filing.
            if agreed:
                current["evidence"]["current_assets"]["value"] = assets
                current["evidence"]["current_liabilities"]["value"] = liabilities
            route.fulfill(response=response, json=data)

        path = origin + "index-financials/0000789019.json"
        page.route(path, packet)
        # Keep the producer's metadata intact only on the receipt conflict.
        for assets, liabilities, ratio, wc, agreed in (
            (207710000000, 168825000000, "1.23033", "38,885,000,000", True),
            (20, 40, "—", "—", False),
            (-1, 100, "—", "—", True), (20, 40, "0.5", "-20", True),
            (100, -1, "—", "—", True), (100, 0, "—", "100", True), (0, 5, "0", "-5", True),
        ):
            with page.expect_response(path):
                panel.get_by_text("Load annual facts").click()
            table = panel.locator("#annual-cash-checks")
            expect(table).to_be_visible(timeout=20000)
            for i, (name, expected) in enumerate((("Current ratio", ratio), ("Working capital", wc))):
                expect(panel.locator("table").first.locator("tbody td").nth(i)).to_have_text(expected)
                cells = table.locator("tbody tr").filter(has_text=name).locator("td")
                expect(cells.nth(2)).to_have_text(expected)
                if expected == "—":
                    expect(cells.nth(4)).to_have_text("—")
                    expect(cells.nth(5)).to_contain_text("sign" if agreed else "invalid receipt")
            expect(table).to_contain_text("66,987,000,000")
        self.assertFalse(errors)
        page.close()
