"""Exercise opt-in public release cutoffs with no private input or external request."""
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


class PublishedDateLinksBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_published_date_links(self):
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
            page.locator("#shell-inspect").click()
            hub = page.locator("#shell-published-clock")
            hub.locator("summary").click()
            day = hub.get_by_label("Released through")
            day.fill("2025-12-31")
            credit = page.locator("#bank-credit-history")
            stress = page.locator("#bank-stress-history")
            payments = page.locator("#bea-payments")
            fx = page.locator("#official-fx-reference")
            dates = [credit.get_by_label("Credit data through"), stress.get_by_label("Fed editions through"),
                     payments.get_by_label("BEA known through ET"), fx.get_by_label("FX release cutoff")]
            old = [el.input_value() for el in dates]
            source = fx.get_by_label("Official FX observation")
            base = fx.get_by_label("FX base currency")
            quote = fx.get_by_label("FX quote currency")
            # Leave the FX disclosure closed during the first link cycle.
            self.assertFalse(fx.evaluate("el => el.open"))
            before = page.locator("#shell-filing-clock input").input_value()
            apply = hub.get_by_role("button", name="Apply publication dates")
            apply.press("Enter")
            for index, el in enumerate(dates):
                expect(el).to_have_value("2025-12-31" + ("T23:59" if index == 2 else ""))
                self.assertTrue(el.evaluate("el => el.readOnly"))
            expect(payments.get_by_text("Latest release", exact=True)).to_be_disabled()
            expect(page.locator("#shell-filing-clock input")).to_have_value(before)
            day.fill("2099-01-01")
            apply.click()
            expect(hub).to_contain_text("Current filters are unchanged")
            expect(dates[0]).to_have_value("2025-12-31")
            day.fill("2026-10-28")
            hub.get_by_label("FDIC credit").uncheck()
            apply.click()
            expect(dates[0]).to_have_value(old[0])
            expect(dates[1]).to_have_value("2026-10-28")
            expect(source).to_have_value("H10-2026-10-23")
            hub.get_by_role("button", name="Restore publication dates").click()
            for el, original in zip(dates, old):
                expect(el).to_have_value(original)
                self.assertFalse(el.evaluate("el => el.readOnly"))
            expect(payments.get_by_text("Latest release", exact=True)).to_be_enabled()
            self.assertEqual(source.input_value(), source.locator("option").first.get_attribute("value"))
            self.assertNotEqual(source.input_value(), "H10-2026-10-23")
            # A deliberate independent edition and pair must survive a second link.
            source.select_option("H10-2026-12-11", force=True)
            base.select_option("USD", force=True)
            quote.select_option("EUR", force=True)
            day.fill("2026-10-28")
            apply.click()
            expect(source).to_have_value("H10-2026-10-23")
            hub.get_by_role("button", name="Restore publication dates").click()
            expect(source).to_have_value("H10-2026-12-11")
            expect(base).to_have_value("USD")
            expect(quote).to_have_value("EUR")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
