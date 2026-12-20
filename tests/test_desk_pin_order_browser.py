"""Reorder saved pins and filter local navigation history without changing routes."""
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


class DeskPinOrderBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_pin_moves(self):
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
        try:
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            menu = page.locator("#shell-navigation")
            pins = page.locator("#shell-pins")
            def shelf():
                if not menu.evaluate("el => el.open"):
                    menu.locator("summary").click()

            def command(name):
                if menu.evaluate("el => el.open"):
                    menu.locator("summary").click()
                page.keyboard.press("Control+k")
                field = page.locator("#terminal-command-query")
                field.fill(name)
                field.press("Enter")
                expect(page.locator("#terminal-command")).to_be_hidden()

            command("AAPL DES")
            shelf()
            page.locator("#shell-pin-function").click()
            page.locator("#shell-pin-company").click()
            rows = pins.locator("li")
            expect(rows).to_have_count(2)
            expect(rows.first).to_contain_text("AAPL")
            first = rows.first.locator("button").first
            first.press("Alt+ArrowDown")
            expect(rows.last).to_contain_text("AAPL")
            expect(rows.last.locator("button").first).to_be_focused()
            expect(rows.last.locator('[data-move="1"]')).to_be_disabled()
            page.reload()
            page.wait_for_function("window.yelskyReportReady === true")
            shelf()
            expect(rows.last).to_contain_text("AAPL")
            rows.last.locator('[data-move="-1"]').click()
            expect(rows.first).to_contain_text("AAPL")
            command("MSFT DES")
            shelf()
            recent = page.locator("#shell-recent")
            query = page.get_by_label("Filter recent functions and issuers")
            query.fill("aapl")
            expect(recent).to_contain_text("AAPL")
            expect(recent).not_to_contain_text("MSFT")
            query.fill("no matching ticker")
            expect(recent).to_contain_text("No matching history")
            query.fill("")
            expect(recent).to_contain_text("MSFT")
            expect(rows).to_have_count(2)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
