"""Check cross-panel issuer isolation on a loopback Graphite report."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
from threading import Thread
from types import SimpleNamespace
import unittest

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class InspectorDesktop(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires the UI dependencies")
    def test_inspector_and_routes(self):
        from browser_financials import fixture
        from browser_institutional import routes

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
                            routes(browser, width, SimpleNamespace(url=url))
                            self.check_width(browser, width, url)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check_width(self, browser, width, url):
        page = browser.new_page(viewport={"width": width, "height": 900}, service_workers="block")
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url)
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=20000)

        def command(text):
            page.keyboard.press("Control+k")
            query = page.locator("#terminal-command-query")
            query.fill(text)
            expect(page.locator("#terminal-command-results [aria-selected=true]")).to_be_visible()
            query.press("Enter")
            expect(page.locator("#terminal-command")).to_be_hidden()

        command("AAPL US EQUITY FA")
        expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
        page.locator("#shell-research-group").select_option("A")
        page.locator("#shell-inspect").click()
        evidence = page.locator("#shell-evidence")
        expect(evidence).to_contain_text("AAPL")
        expect(evidence).to_contain_text("Revenues")
        opening = evidence.inner_text()
        command("MSFT DES")
        expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
        self.assertEqual(evidence.inner_text(), opening)
        inspector = page.locator("#shell-inspector-group")
        inspector.select_option("A")
        expect(evidence).to_contain_text("MSFT")
        expect(evidence).not_to_contain_text("AAPL")
        expect(evidence.locator(".shell-observation")).to_have_text("Unavailable")
        expect(evidence).not_to_contain_text("Revenues")
        expect(evidence.locator("a")).to_have_count(0)
        inspector.select_option("")
        expect(evidence).to_contain_text("AAPL")
        self.assertEqual(evidence.inner_text(), opening)
        page.locator("#shell-inspect-selection").click()
        expect(evidence).to_contain_text("MSFT")
        command("AAPL US EQUITY FA")
        expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
        expect(evidence).to_contain_text("MSFT")
        inspector.select_option("A")
        self.assertEqual(evidence.inner_text(), opening)
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        self.assertFalse(errors)
        print(width, "inspector isolation, rejoining and stale evidence checks passed", flush=True)
        page.close()
