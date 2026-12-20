"""Keyboard routing and issuer cutoff preservation at six widths."""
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


class ResearchCommandsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_dated_panel_commands(self):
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
            query = page.locator("#terminal-command-query")
            options = page.locator("#terminal-command-results [role=option]")

            def visit(text, route, panel):
                page.keyboard.press("Control+k")
                query.fill("? " + text)
                expect(options).to_have_count(1)
                expect(options.first).to_have_attribute("aria-selected", "true")
                query.press("Enter")
                expect(page.locator("#terminal-command")).to_be_hidden()
                target = page.locator("#" + panel)
                expect(target).to_be_visible()
                self.assertEqual(page.evaluate("location.hash"), "#" + route)
                self.assertTrue(target.evaluate("el => el.contains(document.activeElement)"))
                page.wait_for_function("id=>history.state?.yelskyShell?.target?.panel===id", arg=panel)

            visit("G20 peer", "desk", "country-cycle")
            expect(page.locator("#country-cycle > details")).to_have_attribute("open", "")
            visit("CET1", "desk", "bank-stress-history")
            visit("FDIC", "desk", "bank-credit-history")
            visit("BEA payments", "desk", "bea-payments")
            visit("ECB reference", "desk", "official-fx-reference")
            visit("FIFO", "investments", "investment-book")
            visit("H10 drawdown", "risk", "risk-history")
            visit("BEA payments", "desk", "bea-payments")
            page.go_back()
            expect(page.locator("#risk-history")).to_be_visible()
            page.keyboard.press("Control+k")
            query.fill("? segment recasts")
            expect(options).to_have_count(0)
            query.press("Escape")
            page.keyboard.press("Control+k")
            query.fill("MODEL")
            query.press("Enter")
            search = page.get_by_role("searchbox", name="Find company for financial model")
            search.fill("MSFT")
            page.get_by_role("button", name="Open model", exact=True).click()
            page.get_by_role("tab", name="Extended research").wait_for()
            visit("annual filing receipts", "models", "annual-receipts")
            visit("fiscal period bridge", "models", "period-bridge")
            visit("segment recasts", "models", "reported-segment-results")
            desk = page.locator("#public-filing-desk")
            expect(desk).to_contain_text("MSFT")
            before = desk.get_by_label("Filed before", exact=True)
            before.fill("2026-10-28")
            visit("SEC model filing evidence", "models", "public-filing-desk")
            expect(before).to_have_value("2026-10-28")
            expect(desk.locator('a[href*="000119312526436133"]')).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
