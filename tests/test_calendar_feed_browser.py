"""No-network regression for incomplete Calendar and News data in a built report."""
import json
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


class CalendarFeedBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_calendar_sources(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        folder = case.path / "site"
        folder.mkdir()
        path = folder / "index.html"
        build_report(case.db, path, "2026-11-17")
        html = path.read_text(encoding="utf-8")
        raw = html.split("const report=", 1)[1].split(";\nconst $", 1)[0]
        data = json.loads(raw)
        issuer = data["rows"][0]
        filing = {"form": "8-K", "filing_date": "2026-11-12",
                  "accession": "0000000001-26-000001", "primary_document": "sample.htm"}
        issuer["event_evidence"] = [
            filing, dict(filing, filing_date="2026-11-17", accession="0000000001-26-000002"),
            dict(filing, filing_date=None, accession="0000000001-26-000003"),
        ]
        data["extended_research"] = {
            "calendar": {"rows": [{"symbol": issuer["ticker"], "date": "2026-11-12",
                                   "values": {"epsEstimated": 0, "epsActual": 2}}, None]},
            "additional_calendars": {"economic-calendar": {"status": "available", "rows": {}},
                                     "dividends-calendar": {"status": "access_denied", "rows": []}},
        }
        path.write_text(html.replace("const report=" + raw, "const report=" +
                                     json.dumps(data).replace("<", "\\u003c"), 1), encoding="utf-8")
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
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width, issuer["cik"])
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width, issuer_cik):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        try:
            page.goto(origin + "#calendar")
            page.locator("#calendar-month").fill("2026-11")
            status = page.locator("#calendar-status")
            expect(status).to_contain_text("FMP earnings status unavailable")
            expect(status).to_contain_text("economic invalid rows")
            expect(status).to_contain_text("dividends access_denied")
            expect(status).not_to_contain_text("undefined")
            page.locator('.calendar-day[aria-label="2026-11-12, 2 events"]').click()
            events = page.locator("#calendar-day-events")
            expect(events).to_contain_text("Earnings")
            expect(events).to_contain_text("SEC filing")
            page.locator("#calendar-kind").select_option("filing")
            expect(events).not_to_contain_text("Earnings")
            expect(events.locator('a[href^="https://www.sec.gov/Archives/edgar/data/"]')).to_have_count(1)
            expect(page.locator('.calendar-day[aria-label="2026-11-17, 0 events"]')).to_have_count(1)
            page.locator("#calendar-kind").select_option("earnings")
            expect(events).not_to_contain_text("SEC filing")
            expect(events).to_contain_text("EPS estimate 0")
            page.locator("#calendar-from").fill("2026-11-13")
            expect(events).to_contain_text("No events")
            page.goto(origin + "#news")
            page.locator("#view-news .event-drawer").filter(has=page.locator("#earnings-calendar")).locator("summary").click()
            expect(page.locator("#earnings-calendar")).to_contain_text("FMP calendar · status unavailable")
            expect(page.locator("#earnings-count")).to_have_text("1 event")
            expect(page.locator("#news-events .news-item")).to_have_count(1)
            expect(page.locator("#news-events a")).to_have_attribute(
                "href", f"https://www.sec.gov/Archives/edgar/data/{int(issuer_cik)}/"
                        "000000000126000001/0000000001-26-000001-index.htm")
            self.assertFalse(errors, errors)
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
