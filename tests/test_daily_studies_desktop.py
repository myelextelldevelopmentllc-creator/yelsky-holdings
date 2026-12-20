"""Loopback desktop test of the local Graphite price editor and daily studies."""
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import math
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


def history(step=1):
    lines = []
    for i in range(45):
        value = 100 + 0.8*i + 5*math.sin(2*math.pi*i/9) + 2*math.cos(2*math.pi*i/5)
        day = date(2024, 1, 1) + timedelta(days=step*i)
        lines.append(f"{day}\t{value}\t{value+2}\t{value-1}\t{value}\t200")
    return "\n".join(lines)


class PriceStudies(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_daily_desktop(self):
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
                    for width in (1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, url, width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, url, width):
        page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        page.set_default_timeout(20000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url)
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=25000)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts", exact=True).click()
        page.locator("#gp").get_by_text("Local market data", exact=True).click()
        entry = page.locator("#gp-entry")
        target = page.get_by_label("Daily price target")
        apply = page.get_by_role("button", name="Apply bars", exact=True)
        clear = page.get_by_role("button", name="Clear bars", exact=True)
        entry.fill(history())
        apply.click()
        panel = page.locator("#gp-daily")
        expect(panel).to_contain_text("2024-02-14")
        expect(panel).to_contain_text("Historical observations")
        expect(page.locator("#gp-momentum")).to_contain_text("62.048236")
        values = page.locator("#gp-signals td")
        expect(values.nth(1)).to_have_text("5.298922")
        expect(values.nth(2)).to_have_text("-0.505013")
        expect(values.nth(3)).to_have_text("37.206292")
        expect(values.nth(4)).to_have_text("—")
        target.select_option("benchmark")
        entry.fill(history())
        apply.click()
        expect(values.nth(4)).to_have_text("1")
        expect(panel.locator("tbody td").nth(4)).to_have_text("1")
        # Every benchmark return equals log(2). A rounded mean must not
        # create a spurious numeric coefficient, including a displayed zero.
        entry.fill("\n".join(
            f"{date(2024, 1, 1) + timedelta(days=i)},{2**i},{2**i},{2**i},{2**i},200"
            for i in range(45)
        ))
        apply.click()
        expect(values.nth(4)).to_have_text("—")
        expect(panel.locator("tbody td").nth(4)).to_have_text("—")
        expect(panel.locator("tbody td").nth(5)).to_contain_text("44")
        print(width, "Constant-return benchmark withheld", flush=True)
        clear.click()
        expect(values.nth(4)).to_have_text("—")
        target.select_option("price")
        entry.fill(history().replace("2024-02-14", "2099-02-14"))
        apply.click()
        expect(page.locator("#gp-load")).to_contain_text("Entry rejected")
        expect(panel).to_contain_text("2024-02-14")
        entry.fill(history(7))
        apply.click()
        expect(panel).to_contain_text("Sparse history")
        expect(values.nth(3)).to_have_text("—")
        expect(panel.locator("tbody td").first).to_have_text("—")
        # Only February has both a preceding and following month.
        entry.fill(history())
        apply.click()
        detail = panel.locator("details")
        detail.locator("summary").click()
        expect(detail).to_contain_text("Need three consecutive calendar months.")
        entry.fill("\n".join(
            f"{day},{v},{v},{v},{v},200" for day, v in
            [("2024-01-31", 100), ("2024-02-29", 110), ("2024-03-01", 99)]
        ))
        apply.click()
        if not detail.evaluate("node => node.open"):
            detail.locator("summary").click()
        expect(detail.locator("tbody tr")).to_have_count(1)
        expect(detail.locator("tbody td")).to_have_text(["Feb", "1", "10", "1", "10", "10"])
        print(width, "Seasonality detail, missing month and terminal month checked", flush=True)
        clear.click()
        expect(panel).to_have_count(0)
        expect(entry).to_have_value("")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertFalse(errors)
        print(width, "GP daily studies, typed bars, sparse dates and reference isolation passed", flush=True)
        page.close()
