"""Check custom factor coverage on a loopback Graphite report."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class DesktopWeightCoverage(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires the UI dependencies")
    def test_missing_and_zero_percentiles(self):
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
        def scores(route):
            response = route.fetch()
            data = response.json()
            for row in data["rows"]:
                row["screens"].setdefault("quality", {}).update(score=50, components={
                    "roic_estimate": {"percentile": 90},
                    "fcf_consistency": {"percentile": None},
                    "operating_margin_stability": {"percentile": 0},
                    "liabilities_to_assets": {"percentile": "0"},
                })
            route.fulfill(response=response, json=data)

        page.route("**/index-data/chunk-*.json*", scores)
        page.goto(url + "#universe")
        form = page.locator("#scan-form")
        form.wait_for(state="visible")
        form.locator("#scan-strategy").select_option("quality")
        form.get_by_text("Customize factor weights", exact=True).click()
        custom = form.locator("#scan-custom")
        custom.check()
        form.locator("#scan-query").fill("AAPL")
        run = form.get_by_role("button", name="Run scan", exact=True)
        status = page.locator("#scan-status")

        def scan(second, share, minimum, expected):
            inputs = form.locator("#scan-weights input")
            for i in range(inputs.count()):
                field = inputs.nth(i)
                name = field.get_attribute("data-factor")
                amount = share if name == "roic_estimate" else 100 - share if name == second else 0
                field.fill(str(amount))
            form.locator("#scan-score").fill(str(minimum))
            run.click()
            self.assertIn(f"Scan complete. {expected} eligible matches", status.inner_text())

        # The generated quality strategy requires 70% coverage. Only a
        # legitimate numeric zero can bring a half-covered score down to 45.
        scan("fcf_consistency", 50, 0, 0)
        scan("fcf_consistency", 75, 90, 1)
        scan("operating_margin_stability", 50, 45, 1)
        scan("operating_margin_stability", 50, 46, 0)
        scan("liabilities_to_assets", 50, 0, 0)
        custom.uncheck()
        run.click()
        self.assertIn("Scan complete. 1 eligible matches", status.inner_text())
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertFalse(errors)
        print(width, "Desktop weight coverage and saved score reset passed", flush=True)
        page.close()
