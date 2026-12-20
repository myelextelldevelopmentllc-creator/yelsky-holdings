"""Inspect public receipt navigation and Retry-After enforcement using loopback responses."""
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


class PublicConnectionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_public_receipt_coverage(self):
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
        calls = []
        series = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
        stamp = (datetime.now(timezone.utc)-timedelta(days=2)).isoformat()
        headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Retry-After"}

        def intercept(route):
            request = route.request
            if request.url.startswith(origin):
                return route.continue_()
            if "/availability" in request.url or "authorization" in request.headers:
                errors.append("Unexpected private request")
            if request.url == series:
                calls.append(request.url)
                if len(calls) == 1:
                    return route.fulfill(headers=headers, json={"checked": stamp,
                        "series": {"gdp": [["2025Q1", 0], ["2025Q2", 2.4]]}})
                return route.fulfill(headers={**headers, "Retry-After": "300"}, status=429,
                                     body="detail excluded")
            return route.abort()

        def public_command():
            page.keyboard.press("Control+k")
            query = page.locator("#terminal-command-query")
            query.fill("API Control Center")
            expect(page.locator("#terminal-command-results [aria-selected=true]")).to_have_count(1)
            query.press("Enter")
            expect(page.locator("#provider-status-summary")).to_be_focused()

        page.route("**/*", intercept)
        try:
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            public_command()
            output = page.locator("#public-session-checks")
            expect(output).to_contain_text("Load indicators")
            self.assertEqual(calls, [])
            page.evaluate("location.hash='desk'")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            expect(page.locator("#official-series [data-series='gdp']")).to_be_visible()
            public_command()
            expect(output).to_contain_text("1 automated series")
            expect(output).to_contain_text("refresh overdue")
            expect(output).to_contain_text(" ms")
            latest = output.locator("tbody tr").first.locator("td").last.inner_text()
            self.assertIn("UTC", latest)
            page.evaluate("location.hash='desk'")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            if len(calls) == 1 and page.locator("#load-series").is_enabled():
                page.locator("#load-series").click()
            expect(page.locator("#official-series")).to_contain_text("Indicator refresh unavailable")
            page.locator("#load-series").click()
            expect(page.locator("#official-series")).to_contain_text("Indicator refresh waiting.")
            public_command()
            expect(output).to_contain_text("Quota reached · HTTP 429")
            expect(output).to_contain_text("Try after")
            expect(output).not_to_contain_text("1 automated series")
            expect(output).not_to_contain_text("detail excluded")
            expect(output.locator("tbody tr").first.locator("td").last).to_have_text(latest)
            self.assertEqual(len(calls), 2)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
