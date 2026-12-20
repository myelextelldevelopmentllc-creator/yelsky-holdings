"""Local price notification races with simulated delivery only."""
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


class NoticeRaceBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_notice_races(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        with sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch()
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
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

        def sample(route):
            response = route.fetch()
            data = response.json()
            for row in data["rows"]:
                row["market_price"] = dict(as_of="2026-12-18", source="Synthetic close", close=121,
                                           currency="USD", adjustment_policy="unadjusted")
            route.fulfill(response=response, json=data)

        def open_rules():
            if not page.locator(".terminal-toolbox").evaluate("el=>el.open"):
                page.locator(".terminal-toolbox summary").click()
            page.locator('[data-terminal-tab="alerts"]').click()

        page.route("**/index-data/*.json", sample)
        page.add_init_script("""
            window.notices=[];
            window.Notification=class FakeNotification {
              static permission="granted";
              constructor(title,opts){window.notices.push([title,opts.body])}
            };
        """)
        try:
            page.goto(origin+"#terminal")
            page.wait_for_function("window.yelskyReportReady === true")
            page.locator("#terminal-alert-security option").first.wait_for(state="attached")
            open_rules()
            host = page.locator("#terminal-alert-list")
            page.locator("#terminal-alert-level").fill("120")
            page.locator("#terminal-alert-form button").click()
            expect(host).to_contain_text("Threshold met")
            page.evaluate("""async () => {
              await new Promise(ready=>{
                navigator.locks.request("yelsky.terminal.noticeReceipts",
                  ()=>new Promise(resolve=>{window.resumeDelivery=resolve;ready()}));
              });
            }""")
            host.get_by_text("Enable notices for this tab").click()
            expect(host).to_contain_text("Checking prior notices")
            page.evaluate("""() => {
              window.saved = localStorage.getItem('yelsky.terminal.alerts');
              localStorage.setItem('yelsky.terminal.alerts','[]');
              window.resumeDelivery();
            }""")
            expect(host).to_contain_text("Saved rules changed")
            self.assertEqual(page.evaluate("notices.length"), 0)
            self.assertIsNone(page.evaluate("localStorage.getItem('yelsky.terminal.noticeReceipts')"))
            page.evaluate("localStorage.setItem('yelsky.terminal.alerts',window.saved)")
            open_rules()
            expect(host).to_contain_text("Desktop notice requested")
            open_rules()
            expect(host).to_contain_text("already checked")
            self.assertEqual(page.evaluate("notices.length"), 1)
            host.get_by_text("Turn off desktop notices").click()
            page.locator("#terminal-alert-level").fill("100")
            page.locator("#terminal-alert-form button").click()
            expect(host.get_by_text("Remove rule")).to_have_count(2)
            self.assertEqual(page.evaluate("notices.length"), 1)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
