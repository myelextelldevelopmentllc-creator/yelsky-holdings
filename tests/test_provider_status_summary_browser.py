"""Public feed diagnostics in a generated site. All network outcomes are simulated."""
from datetime import datetime, timedelta, timezone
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


class PublicProviderStatus(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_existing_public_reads_only(self):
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
                    for width in (1280, 1440, 1920, 2560, 3440):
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
        series = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
        flights = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/flights"
        headers = {"Access-Control-Allow-Origin": "*"}
        stamp = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()

        def intercept(route):
            request = route.request
            if request.url.startswith(origin):
                return route.continue_()
            if "/availability" in request.url:
                errors.append("unexpected private diagnostic")
            if request.url == series or request.url.startswith(flights):
                self.assertNotIn("authorization", request.headers)
                calls.append(request.url)
                if request.url == series:
                    if calls.count(series) == 1:
                        return route.fulfill(headers=headers, json={
                            "checked": stamp, "series": {"gdp": [["2025Q1", 0], ["2025Q2", 2.4]]}})
                    return route.fulfill(headers=headers, status=403, body="private response text")
                return route.fulfill(status=503, headers={**headers,
                    "Access-Control-Expose-Headers": "X-Feed-Status, Retry-After",
                    "X-Feed-Status": "flight-quota", "Retry-After": "3600"})
            return route.abort()

        page.route("**/*", intercept)
        page.goto(origin + "#data")
        output = page.locator("#public-session-checks")
        expect(output).to_contain_text("Load indicators")
        self.assertEqual(calls, [])
        page.evaluate("location.hash='desk'")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        expect(page.locator("#official-series [data-series='gdp']")).to_be_visible()
        page.evaluate("location.hash='data'")
        expect(output).to_contain_text("1 automated series")
        expect(output).to_contain_text("refresh overdue")
        page.evaluate("location.hash='atlas'")
        page.locator("#live-traffic summary").first.click()
        page.locator("#track-flights").click()
        expect(page.locator("#flight-map-alternative")).to_be_attached()
        page.evaluate("location.hash='data'")
        expect(output).to_contain_text("Quota reached · HTTP 503")
        expect(output).to_contain_text("Try after")
        expect(output).to_contain_text("1 automated series")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertEqual(len(calls), 2)
        page.evaluate("location.hash='desk'")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        if calls.count(series) == 1 and page.locator("#load-series").is_enabled():
            page.locator("#load-series").click()
        expect(page.locator("#official-series")).to_contain_text("Indicator refresh unavailable")
        page.evaluate("location.hash='data'")
        expect(output).to_contain_text("Request failed · HTTP 403")
        expect(output).not_to_contain_text("private response text")
        expect(output).not_to_contain_text("1 automated series")
        self.assertEqual(len(calls), 3)
        page.reload()
        expect(output).to_contain_text("Load indicators")
        self.assertEqual(len(calls), 3)
        self.assertFalse(errors, errors)
        page.close()
