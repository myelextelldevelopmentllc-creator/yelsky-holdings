"""Only display benchmark statistics with a matched latest return."""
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


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


from test_daily_studies_desktop import history


class DatedStudyBasis(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_dated_basis(self):
        from browser_financials import fixture

        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(temp) / "report"
            fixture(root)
            handler = partial(Quiet, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    url = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, url, width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, url, width):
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
        panel = page.locator("#gp-daily")
        expect(panel).to_contain_text("2024-02-14")
        expect(panel).to_contain_text("Historical observations")
        expect(page.locator("#gp-momentum")).to_contain_text("62.048236")
        values = page.locator("#gp-signals td")
        beta = panel.locator("tbody td").nth(4)
        target.select_option("benchmark")
        rows = history().splitlines()
        for ref in (rows[:40], rows[:-2] + rows[-1:]):
            entry.fill("\n".join(ref))
            apply.click()
            expect(values.nth(4)).to_have_text("—")
            expect(beta).to_have_text("—")
            expect(panel).to_contain_text("Beta and correlation withheld")
            expect(panel).to_contain_text("Matched intervals 2024-01-01 to " + ref[-1 if len(ref) == 40 else -2][:10])
            entry.fill(history())
            apply.click()
            expect(panel).not_to_contain_text("Beta and correlation withheld")
            expect(panel).to_contain_text("Reference through 2024-02-14")
            expect(values.nth(4)).to_have_text("1")
            expect(beta).to_have_text("1")
        clear.click()
        expect(values.nth(4)).to_have_text("—")
        expect(panel).not_to_contain_text("Reference through")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"))
        self.assertFalse(errors)
        page.close()
