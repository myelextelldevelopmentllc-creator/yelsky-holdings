"""Existing macro panels retain controls when paired, resized, swapped and restored."""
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


class ReleaseLayoutBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_release_layout(self):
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
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            bar = page.locator("#release-layout")
            pair = page.locator("#release-pair")
            first = bar.get_by_label("First release panel")
            second = bar.get_by_label("Second release panel")
            size = bar.get_by_label("First panel width")
            apply = bar.get_by_role("button", name="Compare releases")
            credit = page.locator("#bank-credit-history")
            fed = page.locator("#bank-stress-history")
            bea = page.locator("#bea-payments")
            credit.locator(":scope > summary").click()
            day = credit.get_by_label("Credit data through")
            day.fill("2026-10-01")
            first.select_option("bank-credit-history")
            second.select_option("bank-credit-history")
            apply.click()
            expect(bar).to_contain_text("Choose two different")
            expect(second).to_be_focused()
            second.select_option("bank-stress-history")
            apply.press("Enter")
            expect(pair.locator(":scope > details")).to_have_count(2)
            expect(fed).to_have_attribute("open", "")
            expect(day).to_have_value("2026-10-01")
            size.press("End")
            expect(size).to_have_value("65")
            size.press("Home")
            size.press("ArrowRight")
            expect(size).to_have_value("36")
            self.assertEqual(page.evaluate("history.state.yelskyShell.layout.releases.split"), 36)
            if width == 390:
                expect(bar).to_contain_text("Stacked")
            else:
                size.press("End")
                page.wait_for_function("""() => {
                    const [a,b] = document.querySelectorAll('#release-pair > details');
                    return a.offsetTop === b.offsetTop && a.clientWidth > b.clientWidth;
                }""")
            bar.get_by_role("button", name="Swap", exact=True).click()
            expect(pair.locator("details").first).to_have_id("bank-stress-history")
            expect(day).to_have_value("2026-10-01")
            second.select_option("bea-payments")
            apply.click()
            expect(bea).to_have_attribute("open", "")
            expect(day).to_have_value("2026-10-01")
            nav = page.locator("#shell-navigation")
            if not nav.evaluate("el => el.open"):
                nav.locator("summary").click()
            page.locator("#shell-template-name").fill("Public credit and payments")
            page.locator("#shell-save-workspace button").click()
            if nav.evaluate("el => el.open"):
                nav.locator("summary").click()
            bar.get_by_text("Restore panels", exact=True).click()
            expect(pair).to_have_count(0)
            expect(first).to_be_focused()
            expect(credit).to_have_attribute("open", "")
            nav.locator("summary").click()
            page.locator("#shell-templates").get_by_role("button", name="Public credit and payments", exact=True).click()
            expect(pair.locator(":scope > details")).to_have_count(2)
            expect(first).to_have_value("bank-stress-history")
            expect(second).to_have_value("bea-payments")
            expect(day).to_have_value("2026-10-01")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
