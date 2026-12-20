"""Check the date and evidence requirements on the standalone plot and saved portfolio."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import tempfile
from threading import Thread
import unittest

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


from test_daily_studies_desktop import history


class PortfolioPairAlignment(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_portfolio_pair_alignment(self):
        from browser_financials import fixture

        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(temp) / "report"
            fixture(root)
            keys = []
            for chunk in sorted((root / "index-data").glob("chunk-*.json")):
                data = json.loads(chunk.read_text())
                for row in data["rows"][:2-len(keys)]:
                    row["market_price"] = {"close": 105, "as_of": "2026-11-16",
                                           "source": "Local QA", "currency": "USD"}
                    keys.append(":".join([row["cik"], row["exchange"], row["ticker"]]))
                chunk.write_text(json.dumps(data))
            self.assertEqual(len(set(keys)), 2)
            handler = partial(Quiet, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    url = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, url, width, keys)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, url, width, keys):
        page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url)
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=25000)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts", exact=True).click()
        page.locator("#gp").get_by_text("Local market data", exact=True).click()
        entry = page.locator("#gp-entry")
        target = page.get_by_label("Daily price target")
        apply = page.get_by_role("button", name="Apply bars", exact=True)
        clear = page.get_by_role("button", name="Clear bars", exact=True)
        entry.fill(history())
        apply.click()
        target.select_option("benchmark")
        rows = history().splitlines()
        entry.fill("\n".join(rows[:40]))
        apply.click()
        page.locator("#gp-mode").select_option("Correlation")
        basis = page.locator("#gp-source")
        expect(basis).to_contain_text("Asset through 2024-02-14")
        expect(basis).to_contain_text("Reference through 2024-02-09")
        expect(basis).to_contain_text("including the final interval")
        entry.fill(history())
        apply.click()
        expect(basis).to_contain_text("Reference through 2024-02-14")
        expect(basis).not_to_contain_text("including the final interval")
        expect(page.locator("#gp-output")).to_be_enabled()
        # Use the built report's fixtures and disposable browser storage only.
        page.evaluate("""keys => {
            const tx={quantity:1,price:100,fee:0};
            const ledger=[{...tx,side:"deposit",price:300}];
            for(const key of keys) ledger.push({...tx,side:"buy",key});
            localStorage.setItem("yelsky.terminal.ledger",JSON.stringify(ledger));
        }""", keys)
        book = page.locator("#terminal-portfolio-table")
        for n, expected in [(40, False), (45, True), (39, False)]:
            page.evaluate("""([n, keys])=>{
                for(const [i,key] of keys.entries()){
                    const points=Array.from({length:i?n:45},(_,j)=>({
                        date:new Date(Date.UTC(2024,0,j+1)).toISOString().slice(0,10),value:95+j%5
                    }));
                    localStorage.setItem("yelsky.price-history.v1."+key,
                      JSON.stringify({source:"Local QA",points,adjustment:"split"}));
                }
            }""", [n, keys])
            if not page.locator(".terminal-toolbox[open]").count():
                page.locator(".terminal-toolbox > summary").click()
            page.locator('[data-terminal-tab="portfolio"]').click()
            expect(book).to_be_visible()
            expect(book).to_contain_text("Portfolio concentration")
            if expected:
                expect(book).to_contain_text("Matched log-return correlations")
                expect(book).to_contain_text("2024-02-14")
            else:
                expect(book).not_to_contain_text("Matched log-return correlations")
        self.assertFalse(errors)
        page.close()
