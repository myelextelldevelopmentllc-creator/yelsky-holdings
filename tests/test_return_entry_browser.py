"""Exercise the private return editor on a loopback Graphite report."""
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
        panel.get_by_text("Enter or paste history", exact=True).click()
        panel.get_by_label("Return input format").select_option("values")
        editor = panel.get_by_label("Private risk observations")
        levels = "\n".join(f"2026-01-{i+1:02d}\t{[100,160,124][i] if i<3 else 124}"
                           f"\t{[0,50,-20][i] if i<3 else 0}\t{100+i}" for i in range(31))
        editor.fill(levels)
        apply = panel.get_by_role("button", name="Apply observations")
        apply.click()
        expect(panel).to_contain_text("30 local session returns")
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
        print(width, "private risk entry, closing flows, benchmark and CSV isolation passed", flush=True)
        page.close()
