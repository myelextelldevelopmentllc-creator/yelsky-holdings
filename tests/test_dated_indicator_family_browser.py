"""Exercise the dated study cursor with synthetic USD bars in a local report."""
from datetime import date, timedelta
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


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def daily_bars(step=1):
    for i in range(120):
        day = date(2024, 1, 1) + timedelta(days=step*i)
        close = 110 + (i*7 % 17) + i//11 - (i*5 % 9)
        yield f"{day},{close},{close + 2 + i%3},{close - 2 - i%4},{close},{10*(i%6 + 1)}"


class DatedStudyBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_study_cursor(self):
        from browser_financials import fixture

        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            if not Path(pw.chromium.executable_path).exists():
                self.skipTest("requires Playwright Chromium")
            root = Path(temp) / "report"
            fixture(root)
            handler = partial(Quiet, directory=str(root))
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    url = f"http://127.0.0.1:{server.server_port}/"
                    browser = pw.chromium.launch()
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, url, width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, url, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(15000)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        try:
            page.goto(url)
            page.locator("#monitor-search").fill("AAPL")
            page.locator("#monitor-body button").first.click()
            page.locator('[data-function="GP"]').click()
            page.locator("#gp").get_by_text("Local market data", exact=True).click()
            entry = page.locator("#gp-entry")
            apply = page.get_by_role("button", name="Apply bars", exact=True)
            entry.fill("\n".join(daily_bars()))
            apply.click()
            cursor = page.locator("#gp-dated-studies")
            expect(cursor).to_contain_text("Daily cursor · 2024-04-29 · Entered USD bars")
            values = cursor.locator("td")
            expect(values).to_have_text(["33.333333", "47.222222", "3.912211", "650", "52.061139", "2.586207",
                                         "Shift date 2024-04-03", "124", "121.5", "122.75", "121", "119"])
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"))
            expect(page.locator("#gp-daily")).to_contain_text("Historical observations end more than seven days")
            entry.fill("2024-04-30,15,16,14,15,")
            apply.click()
            expect(page.locator("#gp-load")).to_contain_text("Entry rejected.")
            expect(page.locator("#gp-load")).to_contain_text("Existing series unchanged.")
            expect(cursor).to_contain_text("Daily cursor · 2024-04-29")
            expect(values.nth(3)).to_have_text("650")
            page.locator("#gp-window").select_option("20")
            slider = page.get_by_role("slider", name="Inspect GP observation")
            slider.press("Home")
            expect(cursor).to_contain_text("2024-04-10")
            slider.press("ArrowRight")
            expect(cursor).to_contain_text("2024-04-11")
            page.locator("#gp-back").click()
            page.locator("#gp-back").click()
            expect(cursor).to_contain_text("Daily cursor · 2024-04-09")
            expect(values.nth(2)).to_have_text("4.567338")
            expect(values.nth(9)).to_have_text("119.25")
            expect(values.nth(10)).to_have_text("117")
            page.locator("#gp-interval").select_option("week")
            page.locator("#gp-back").click()
            page.locator("#gp-back").click()
            expect(cursor).to_contain_text("Daily cursor · 2024-04-09")
            expect(values.nth(3)).to_have_text("630")
            expect(values.nth(5)).to_have_text("3.125")
            page.locator("#gp-interval").select_option("day")
            entry.fill("\n".join(list(daily_bars())[:14]))
            apply.click()
            expect(values.nth(0)).to_have_text("53.846154")
            for index in (1, 2, 4, 8, 9, 10, 11):
                expect(values.nth(index)).to_have_text("—")
            entry.fill("\n".join(daily_bars(step=7)))
            apply.click()
            expect(cursor).to_contain_text("Restarted after sparse dates")
            for index in (0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11):
                expect(values.nth(index)).to_have_text("—")
            page.get_by_role("button", name="Clear bars", exact=True).click()
            expect(cursor).to_have_count(0)
            self.assertFalse(errors, errors)
            print(width, "dated studies, warm-up, sparse inputs, cursor and clearing passed", flush=True)
        finally:
            page.close()
