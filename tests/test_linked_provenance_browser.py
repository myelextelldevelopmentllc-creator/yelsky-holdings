"""No-network regression for cross-panel source inspection in a built report."""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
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


class LinkedSeriesBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_source_link_and_replacement(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17", external_data=True)
        with sync_playwright() as pw:
            executable = pw.chromium.executable_path
            if not Path(executable).exists():
                executable = shutil.which("chromium")
            if not executable:
                self.skipTest("requires Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch(executable_path=executable)
                    for width in (390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors, calls = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
        response = {"checked": "2025-04-17T01:15:00Z", "series": {
            "gdp": [["2025Q1", 1.2]], "wti": [["2025-04-15", 75.25]],
            "t10y": [["2025-02-30", 99]], "power": [["2099-99", 999]]}}

        def intercept(route):
            url = route.request.url
            if url.startswith(origin):
                return route.continue_()
            if url != endpoint:
                return route.abort()
            self.assertNotIn("authorization", route.request.headers)
            calls.append(url)
            if len(calls) > 1:
                return route.fulfill(status=503, headers={"Access-Control-Allow-Origin": "*"})
            return route.fulfill(json=response, headers={"Access-Control-Allow-Origin": "*"})

        newer = width in (390, 3440)
        page.clock.set_fixed_time(datetime(2026, 12, 22 if newer else 20, 12, tzinfo=timezone.utc))
        page.route("**/*", intercept)
        try:
            page.goto(origin + "#desk")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            expect(page.locator("#official-series")).to_contain_text("2 of 27 automated series")
            if page.locator("#shell-tools").is_hidden():
                page.locator("#shell-switch").click()
            if page.locator("#shell-inspector").is_hidden():
                page.locator("#shell-inspect").click()
            issuer = page.locator("#shell-company").text_content()
            metric = page.locator("#shell-metric").input_value()
            box = page.locator("#shell-series-evidence")
            box.locator("summary").click()
            select = box.locator("select")
            expect(select.locator("option")).to_have_count(3)
            select.select_option("gdp")
            expect(box).to_contain_text("1.2 % annualized")
            expect(box).to_contain_text("Overdue")
            expect(box).to_contain_text("outside the SEC report cutoff")
            expect(box).to_contain_text("2025-04-17 01:15:00 UTC")
            select.select_option("wti")
            expect(box).to_contain_text("75.25 USD per barrel")
            expect(box.locator("a")).to_have_attribute(
                "href", "https://fred.stlouisfed.org/series/DCOILWTICO")
            self.assertEqual(issuer, page.locator("#shell-company").text_content())
            self.assertEqual(metric, page.locator("#shell-metric").input_value())
            page.locator("#load-series").click()
            expect(page.locator("#official-series")).to_contain_text("Indicator refresh unavailable")
            expect(select.locator("option")).to_have_count(1)
            expect(box).to_contain_text("Table 5.3")
            expect(box).to_contain_text("2026-12-22" if newer else "2026-11-24")
            expect(box).to_contain_text("18.64" if newer else "18.17")
            for old in ("75.25", "2025-04-17", "Checked", "2099-99", "2025-02-30"):
                expect(box).not_to_contain_text(old)
            self.assertEqual(calls, [endpoint, endpoint])
            self.assertFalse(errors, errors)
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
