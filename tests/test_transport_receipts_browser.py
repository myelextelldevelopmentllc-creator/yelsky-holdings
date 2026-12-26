"""Loopback report with strictly local fixtures for all three transport feeds."""
import shutil
import time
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


class TransportReceiptBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_vessel_receipts(self):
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
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch(executable_path=executable)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    for width in (390, 1440):
                        with self.subTest(refresh_width=width):
                            self.check_refreshes(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors, calls = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        host = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/"
        endpoint = host + "vessels"
        now = int(time.time() * 1000)

        def intercept(route):
            url = route.request.url
            if url.startswith(origin):
                return route.continue_()
            if url not in (endpoint, host+"flights", host+"trains"):
                return route.abort()
            calls.append(url)
            if len(calls) == 2 or url != endpoint:
                kind = url.rsplit("/", 1)[-1]
                valid, tied, later = {
                    "vessels": ("MMSI 230123456", "MMSI 230000002", "MMSI 230000003"),
                    "trains": ("Train 123", "Train 456", "Train 789"),
                    "flights": ("ABC123", "DEF456", "GHI789"),
                }[kind]
                retrieved = now + 240000
                point = {"id": valid, "time": retrieved, "lon": 25, "lat": 60}
                if kind == "vessels":
                    point.update(knots=0, ship={"updated": now+290000, "destination": "TEST HARBOR",
                                                "imo": "1234568"})
                conflict = dict(point, id=tied)
                changed = dict(conflict, knots=7) if kind == "vessels" else dict(conflict, lat=61)
                rows = [point, conflict, changed, dict(point, id=later, time=now+300000)]
                if width <= 390:
                    rows.reverse()
                return route.fulfill(json={"kind": kind, "rows": rows, "retrieved": retrieved,
                                           "interval": 200 if kind == "flights" else 60},
                                     headers={"Access-Control-Allow-Origin": "*"})
            if len(calls) > 2:
                code = ("no-recent-data", "invalid-json", "timeout", "http-429")[len(calls)-3]
                headers = {"Access-Control-Allow-Origin": "*",
                           "Access-Control-Expose-Headers": "X-Feed-Status, Retry-After",
                           "X-Feed-Status": code}
                if code == "http-429":
                    headers["Retry-After"] = "660"
                return route.fulfill(status=503, headers=headers)
            position = {"id": "MMSI 230123456", "time": now, "lon": 25, "lat": 60,
                        "knots": 0, "course": 0}
            stale = dict(position, id="MMSI 230000001", ship={
                "name": "OLD NAME", "updated": now - 86400001, "destination": "OLD PORT",
                "draught": 6.8, "eta": "12-31 08:15",
            })
            current = dict(position, ship={
                "name": "EXAMPLE", "updated": now, "destination": "TEST PORT",
                "draught": 25.5, "eta": "02-29 12:15",
            })
            expired = dict(position, id="MMSI 230000003", time=now-300000)
            route.fulfill(json={"kind": "vessels", "rows": [current, stale, expired],
                                "retrieved": "invalid", "interval": 1},
                          headers={"Access-Control-Allow-Origin": "*"})

        page.route("**/*", intercept)
        try:
            page.goto(origin + "#atlas")
            page.evaluate("instant => { Date.now = () => instant; }", now)
            panel = page.locator("#live-traffic")
            panel.locator("summary").first.click()
            panel.locator("#track-vessels").click()
            expect(panel.locator("tbody button")).to_have_count(2)
            expect(panel.locator("[role=status]")).to_contain_text("retrieved unknown time")
            expect(panel.locator("[role=status]")).to_contain_text("refresh every 60s")
            panel.get_by_role("button", name="EXAMPLE · MMSI 230123456", exact=True).click()
            for part in ("Reported destination TEST PORT", "Draught ≥25.5 m", "0 kn", "Course 0°",
                         "Reported ETA 02-29 12:15 UTC (month-day, no year)", "1 observed point"):
                expect(panel).to_contain_text(part)
            panel.get_by_role("button", name="MMSI 230000001", exact=True).click()
            expect(panel).to_contain_text("No recent vessel particulars")
            for part in ("OLD NAME", "OLD PORT", "TEST PORT", "Draught", "Reported ETA"):
                expect(panel).not_to_contain_text(part)
            panel.locator("input[placeholder]").fill("OLD PORT")
            expect(panel).to_contain_text("No matching positions")
            page.evaluate("instant => { Date.now = () => instant; }", now + 300000)
            panel.locator("input[placeholder]").fill("")
            expect(panel).to_contain_text("No recent positions")
            expect(panel.locator("svg circle")).to_have_count(0)
            self.assertEqual(calls, [endpoint])
            def check_mixed(kind, label):
                panel.locator("#track-"+kind).click()
                status = panel.locator("[role=status]")
                expect(status).to_contain_text("IDs withheld for conflicting reports (1)")
                expect(status).to_contain_text("Reports withheld for inconsistent times (1)")
                expect(panel.locator("svg circle")).to_have_count(1)
                expect(panel.locator("tbody button")).to_have_count(1)
                panel.get_by_role("button", name=label, exact=True).click()
                self.assertFalse(page.evaluate("id => JSON.stringify([localStorage,sessionStorage]).includes(id)", label))

            check_mixed("vessels", "MMSI 230123456")
            expect(panel).to_contain_text("Reported destination TEST HARBOR")
            expect(panel).not_to_contain_text("1234568")
            expect(panel).to_contain_text("1 observed point")
            for reason in ("No recent positions reported", "provider response was malformed",
                           "provider request timed out", "Provider request limit reached"):
                panel.locator("#track-vessels").click()
                expect(panel.locator("[role=status]")).to_contain_text(reason)
                expect(panel.locator("svg circle")).to_have_count(0)
            panel.get_by_text("Stop", exact=True).click()
            panel.locator("#track-vessels").click()
            expect(panel.locator("[role=status]")).to_contain_text("Retrying in 660 seconds")
            self.assertEqual(calls, [endpoint] * 6)
            check_mixed("trains", "Train 123")
            check_mixed("flights", "ABC123")
            self.assertEqual(calls, [endpoint] * 6 + [host+"trains", host+"flights"])
            panel.get_by_text("Stop", exact=True).click()
            expect(panel.locator("svg circle")).to_have_count(0)
            self.assertFalse(errors, errors)
        finally:
            page.close()

    def check_refreshes(self, browser, origin, width):
        """One feed selection, two conflicting orders and a long provider hold."""
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors, calls = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        endpoint = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/vessels"
        stamp = 1798000000000
        identifier = "MMSI 230001234"
        first, second = (26, 27) if width == 1440 else (27, 26)
        mixed = [(2340, 31.5, 0), (2400, 32, 0)]
        sequence = [[(0, 25, 0)], [(60, first, 0)], [(60, second, 0)], [(30, 28, 0)],
                    [(240, 29, 0)], None, [(2280, 30, 0)], [(2340, 31, 0)],
                    mixed if width == 390 else mixed[::-1], [], [(2400, 32, 5)], [(2580, 32.5, 0)]]

        def intercept(route):
            url = route.request.url
            if url.startswith(origin):
                return route.continue_()
            if url != endpoint:
                return route.abort()
            n = len(calls)
            calls.append(url)
            headers = {"Access-Control-Allow-Origin": "*"}
            if sequence[n] is None:
                return route.fulfill(status=429, headers={**headers, "Retry-After": "1980",
                                      "Access-Control-Expose-Headers": "Retry-After"})
            points = [{"id": identifier, "lon": lon, "lat": 60, "time": stamp+seen*1000, "knots": speed}
                      for seen, lon, speed in sequence[n]]
            retrieved = stamp+(n*60 if n < 6 else 2280+(n-6)*60)*1000
            return route.fulfill(headers=headers, json={"kind": "vessels", "interval": 60,
                                 "retrieved": retrieved, "rows": points})

        def advance(second_now, by_seconds, request=True):
            page.evaluate("t => { Date.now = () => t; }", stamp+second_now*1000)
            if request:
                with page.expect_response(endpoint):
                    page.clock.fast_forward(by_seconds*1000)
            else:
                page.clock.fast_forward(by_seconds*1000)

        page.route("**/*", intercept)
        page.clock.install()
        try:
            page.goto(origin+"#atlas")
            page.evaluate("t => { Date.now = () => t; }", stamp)
            panel = page.locator("#live-traffic")
            panel.locator("summary").first.click()
            panel.locator("#track-vessels").click()
            panel.get_by_role("button", name=identifier, exact=True).click()
            expect(panel).to_contain_text("1 observed point")
            advance(60, 60)
            expect(panel).to_contain_text("2 observed points")
            expect(panel).to_contain_text(f"{first}.0000° E")
            for second_now, reason in [(120, "conflicting reports (1)"), (180, "Older reports omitted")]:
                advance(second_now, 60)
                expect(panel.locator("[role=status]")).to_contain_text(reason)
                expect(panel.locator("svg circle, tbody tr")).to_have_count(0)
            advance(240, 60)
            expect(panel).to_contain_text("3 observed points")
            expect(panel).to_contain_text("29.0000° E")
            expect(panel.locator("tbody tr:has(button) td").nth(2)).to_have_text("29.0000")
            panel.get_by_text("Observed positions · UTC", exact=True).click()
            expect(panel.locator("details tbody tr td:nth-child(3)")).to_have_text(
                ["25.0000", "28.0000", "29.0000"])
            path = panel.locator('svg path[stroke="var(--gold)"]').get_attribute("d")
            self.assertEqual(path.count("M"), 2)
            advance(300, 60)
            expect(panel.locator("[role=status]")).to_contain_text("Retrying in 1980 seconds")
            advance(2150, 1850, request=False)
            expect(panel.locator("svg circle, tbody tr")).to_have_count(0)
            self.assertEqual(calls, [endpoint]*6)
            advance(2280, 130)
            expect(panel).to_contain_text("1 observed point")
            expect(panel).to_contain_text("30.0000° E")
            expect(panel.locator("details tbody tr")).to_have_count(0)
            self.assertEqual(calls, [endpoint]*7)
            # A later observation in the same response must not mask a
            # contradiction with a previously plotted point.
            advance(2340, 60)
            expect(panel).to_contain_text("31.0000° E")
            advance(2400, 60)
            expect(panel.locator("[role=status]")).to_contain_text("Conflicting historical points withheld (1)")
            expect(panel).to_contain_text("32.0000° E")
            expect(panel).to_contain_text("0 kn")
            expect(panel.locator("svg circle")).to_have_count(1)
            panel.get_by_text("Observed positions · UTC", exact=True).click()
            expect(panel.locator("details tbody tr td:nth-child(3)")).to_have_text(["30.0000", "32.0000"])
            path = panel.locator('svg path[stroke="var(--gold)"]').get_attribute("d")
            self.assertEqual(path, "M210 30 M212 30")
            # After a missing packet, the same observation with changed
            # speed must still be withheld, including from the next trail.
            advance(2460, 60)
            expect(panel.locator("svg circle, tbody tr")).to_have_count(0)
            advance(2520, 60)
            expect(panel.locator("[role=status]")).to_contain_text("conflicting reports (1)")
            expect(panel.locator("svg circle, tbody tr")).to_have_count(0)
            advance(2580, 60)
            expect(panel).to_contain_text("32.5000° E")
            panel.get_by_text("Observed positions · UTC", exact=True).click()
            expect(panel.locator("details tbody tr td:nth-child(3)")).to_have_text(["30.0000", "32.5000"])
            self.assertEqual(calls, [endpoint]*12)
            self.assertFalse(errors, errors)
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
