"""Check the public series inspector and Macro with the same local test response."""
from datetime import datetime, timezone
from functools import partial
import json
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


class PublicSeriesIntegrity(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_public_receipts(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-11-17", external_data=True)
        # Hold the public fixture constant and vary just the effective report day.
        # These views are for eligibility assertions, not financial comparisons.
        html = (folder / "index.html").read_text(encoding="utf-8")
        raw = html.split("const report=", 1)[1].split(";\nconst $", 1)[0]
        for day in ("2026-01-28", "2026-01-29"):
            payload = json.dumps(dict(json.loads(raw), as_of=day)).replace("<", "\\u003c")
            (folder / f"{day}.html").write_text(
                html.replace("const report=" + raw, "const report=" + payload, 1), encoding="utf-8")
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
        page.set_default_timeout(15000)
        endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        response = {"checked": "2025-04-17T01:15:00Z", "series": {
            "t10y": [["2025-02-30", 99]], "gas": [["2025-04-18", 87]],
            "power": [["2099-99", 999]], "m2": [["2025-01", 10], ["2025-03", 8]],
            "CPI": [["2025-03", 123]], "cme": [["2025-04-16", 0]],
            "rent": [["2024", 999]], "home": [["2023", 19999]]}}

        def intercept(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            if route.request.url == endpoint:
                self.assertNotIn("authorization", route.request.headers)
                return route.fulfill(json=response, headers={"Access-Control-Allow-Origin": "*"})
            if "/availability" in route.request.url:
                errors.append("unexpected private connection")
            return route.abort()

        page.clock.set_fixed_time(datetime(2026, 12, 20, 12, tzinfo=timezone.utc))
        page.route("**/*", intercept)
        page.goto(origin + "#storage")
        panel = page.locator("#provider-status")
        panel.locator("summary").first.click()
        expect(panel).to_contain_text("3 published series")
        expect(panel).to_contain_text("refresh overdue")
        expect(panel).to_contain_text("M2 money supply")
        expect(panel).to_contain_text("Solar activity")
        for invalid in ("Median monthly gross rent", "2099-99", "2025-02-30", "2025-04-18", "Median owner-occupied home value"):
            expect(panel).not_to_contain_text(invalid)
        page.evaluate("location.hash='desk'")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        area = page.locator("#official-series")
        expect(area).to_contain_text("3 of 27 automated series")
        expect(area.locator("[data-series]")).to_have_count(3)
        m2 = area.locator('[data-series="m2"]')
        m2.locator("summary").click()
        expect(m2).to_contain_text("-2 billion USD · missing 2025-02")
        expect(area.locator('[data-series="power"]')).to_have_count(0)
        expect(area.locator('[data-reference="power"]')).to_contain_text("Published table")
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        page.evaluate("location.hash='storage'")
        response["checked"] = "2025-02-30T00:00:00Z"
        panel.locator("summary").first.click()
        expect(panel).to_contain_text("Provider report unavailable")
        expect(panel.locator(".source-line")).to_have_count(0)
        response["series"] = {key: [["2024", 100 + i]] for i, key in enumerate(
            ("home", "income", "population", "rent", "units"))}
        for checked, day, count in (("2026-01-28", "2026-01-29", 0),
                                    ("2026-01-29", "2026-01-28", 0),
                                    ("2026-01-29", "2026-01-29", 5)):
            response["checked"] = checked + "T20:00:00Z"
            page.goto(origin + day + ".html#storage")
            panel.locator("summary").first.click()
            expect(panel).to_contain_text(f"{count} published series")
            expect(panel.locator(".source-line")).to_have_count(count)
            page.evaluate("location.hash='desk'")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            expect(area).to_contain_text(f"{count} of 27 automated series")
            expect(area.locator("[data-series]")).to_have_count(count)
            if count:
                expect(area.locator('[data-series="income"]')).to_contain_text("released 2026-01-29")
            else:
                expect(area.locator('[data-series="population"]')).to_have_count(0)
        self.assertFalse(errors, errors)
        page.close()
