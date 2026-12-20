"""Exercise the built issuer evidence and local price-rule controls without outside requests."""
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


class IssuerBusinessBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_issuer_and_price_rules(self):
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
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.goto(origin + "#terminal")
            page.wait_for_function("window.yelskyReportReady === true")
            page.set_default_timeout(6000)
            profile = page.locator("#issuer-business-profile")
            security = page.locator("#terminal-alert-security")

            def select(ticker):
                picker = page.locator(".security-picker")
                if not picker.evaluate("el => el.open"):
                    picker.locator(":scope > summary").click()
                page.locator("#terminal-search").fill(ticker)
                hits = page.locator("#terminal-search-results")
                if not hits.evaluate("el => el.parentElement.open"):
                    hits.locator("xpath=..").locator("summary").click()
                hits.locator("button").first.click()
                expect(page.locator("#terminal-selected")).to_contain_text(ticker)
                page.locator('[data-terminal-tab="snapshot"]').click()
                expect(profile).to_have_count(1)
                profile.locator("summary").click()
                expect(security.locator("option:checked")).to_contain_text(ticker)

            select("MSFT")
            expect(profile).to_contain_text("Agents and Infra")
            expect(profile.locator('a[href$="0001193125-26-436133-index.htm"]')).to_have_count(1)
            expect(profile.locator('a[href$="0001193125-26-323660-index.htm"]')).to_have_count(1)
            first = security.input_value()
            select("AAPL")
            expect(profile).to_contain_text("CIK 0000320193")
            expect(profile.locator('a[href$="0000320193-26-000026-index.htm"]')).to_have_count(1)
            expect(profile.locator('a[href*="/789019/"]')).to_have_count(0)
            self.assertNotEqual(first, security.input_value())
            toolbox = page.locator(".terminal-toolbox")
            if not toolbox.evaluate("e => e.open"):
                toolbox.locator(":scope > summary").click()
            page.locator('[data-terminal-tab="alerts"]').click()
            level = page.locator("#terminal-alert-level")
            save = page.locator("#terminal-alert-form button")
            rules = page.locator("#terminal-alert-list")
            level.fill("120")
            save.click()
            expect(rules).to_contain_text("AAPL above $120")
            rules.get_by_role("button", name="Pause rule").click()
            expect(rules).to_contain_text("Rule paused")
            save.click()
            expect(rules).to_contain_text("already saved")
            expect(rules.get_by_role("button", name="Remove rule")).to_have_count(1)
            rules.get_by_role("button", name="Resume rule").click()
            expect(rules.get_by_role("button", name="Pause rule")).to_be_visible()
            stored = "localStorage.getItem('yelsky.terminal.alerts')"
            original = page.evaluate(stored)
            page.evaluate("""() => {
                const save = Storage.prototype.setItem;
                Storage.prototype.setItem = function(key, value) {
                    if (key === "yelsky.terminal.alerts") throw new DOMException("Full", "QuotaExceededError");
                    return save.call(this, key, value);
                };
                window.restorePriceStorage = () => { Storage.prototype.setItem = save; };
            }""")
            level.fill("125")
            save.click()
            expect(rules).to_contain_text("Could not save")
            self.assertEqual(page.evaluate(stored), original)
            page.evaluate("() => { restorePriceStorage(); localStorage.setItem('yelsky.terminal.alerts', '{'); }")
            save.click()
            expect(rules).to_contain_text("unreadable")
            self.assertEqual(page.evaluate(stored), "{")
            self.assertEqual(errors, [])
        finally:
            context.close()
