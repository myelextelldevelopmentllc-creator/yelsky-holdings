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


if __name__ == "__main__":
    unittest.main()
