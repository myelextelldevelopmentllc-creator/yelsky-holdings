"""Trace superseded private prices and clear stale versions after a date change."""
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


class CloseVersionBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_close_versions(self):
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
            page.goto(origin+"#terminal")
            page.wait_for_function("window.yelskyReportReady === true")
            page.locator('[data-terminal-tab="charts"]').click()
            panel = page.locator("#source-spread")
            panel.locator("summary").first.click()
            basis = dict(instrument="Test", venue="TEST", currency="USD", unit="share",
                         adjustment="raw", closeType="official")
            close = "2026-10-02T20:00:00Z"
            a = dict(basis, session="Friday", close=close, published=close, known=close,
                     price=100, source="A", version=1, withdrawn=False)
            b = dict(a, source="B", price=101)
            changes = [dict(b, version=n, price=100+n, withdrawn=(n == 12),
                            known=f"2026-10-02T20:{n:02d}:00Z") for n in range(2, 13)]
            packet = dict(basis, permitted=True, sources=["A", "B"], sessions=[dict(id="Friday", close=close)],
                          rows=[a, b] + changes)
            panel.get_by_label("Permitted prices").set_input_files(
                dict(name="prices.json", mimeType="application/json", buffer=json.dumps(packet).encode()))
            expect(panel).to_contain_text("0 of 1 comparable")
            expect(panel).to_contain_text("Revisions 11")
            panel.locator("tbody summary").last.click()
            expect(panel).to_contain_text("Latest v12 · Withdrawn")
            panel.get_by_text("Older revisions", exact=True).click()
            expect(panel).to_contain_text("Superseded v1 · Eligible · 101")
            panel.get_by_label("Known by UTC").fill("2026-10-02T20:03")
            expect(panel).to_contain_text("1 of 1 comparable")
            expect(panel).not_to_contain_text("Withdrawn")
            panel.locator("tbody summary").last.click()
            expect(panel).to_contain_text("Latest v3 · Eligible · 103")
            panel.get_by_text("Clear prices", exact=True).click()
            expect(panel.locator("table")).to_have_count(0)
            expect(panel).not_to_contain_text("Revisions")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
