"""Check Economy history, keyboard focus and WDI privacy on a loopback Graphite build."""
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


class WorkspaceOrientationBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_publication_navigation(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17", external_data=True)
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
        context = browser.new_context(viewport={"width": width, "height": 960}, service_workers="block")
        try:
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(origin) else route.abort())
            page = context.new_page()
            errors, attempts = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("request", lambda req: attempts.append(req.url)
                    if req.url == origin+"world-indicators.json" else None)
            page.goto(origin + "#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            page.set_default_timeout(8000)
            macro = page.locator('#graphite-functions [data-function="MACRO"]')
            monitor = page.locator('#graphite-functions [data-function="MON"]')
            current = page.locator('[data-route][aria-current="page"], [data-function][aria-current="page"]')
            heading = page.locator("#view-name")

            def check_current(label, control):
                expect(current).to_have_count(1)
                expect(control).to_have_attribute("aria-current", "page")
                expect(heading).to_be_visible()
                expect(heading).to_have_text(label)
                expect(page).to_have_title(label+" — YELSKY HOLDINGS")
                self.assertEqual(page.url, origin+"#desk")

            def command(text):
                page.keyboard.press("Control+k")
                query = page.locator("#terminal-command-query")
                query.fill(text)
                query.press("Enter")

            desk = page.locator('[data-route="desk"]')
            check_current("Desk overview", desk)
            macro.focus()
            macro.press("Enter")
            check_current("Economy", macro)
            expect(macro).to_have_attribute("aria-pressed", "true")
            expect(monitor).to_have_attribute("aria-pressed", "false")
            expect(page.locator("#official-series")).to_be_focused()
            page.go_back()
            check_current("Desk overview", desk)
            expect(page.locator("#main-content")).to_be_focused()
            page.go_forward()
            check_current("Economy", macro)
            expect(page.locator("#official-series")).to_be_focused()
            monitor.click()
            check_current("Desk overview", desk)
            expect(monitor).to_have_attribute("aria-pressed", "true")
            command("MACRO")
            check_current("Economy", macro)
            area = page.locator("#global-economy")
            details = page.locator("#global-economy > details").first
            if not details.evaluate("el => el.open"):
                details.locator(":scope > summary").click()
            rights = page.locator("#economy-rights")
            rights.check()
            before = len(attempts)
            command("macro wdi")
            check_current("Economy · WDI", macro)
            expect(area).to_be_focused()
            expect(rights).to_be_checked()
            page.go_back()
            check_current("Economy", macro)
            page.go_forward()
            check_current("Economy · WDI", macro)
            expect(rights).to_be_checked()
            self.assertEqual(len(attempts), before)
            self.assertEqual(errors, [])
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
        finally:
            context.close()
