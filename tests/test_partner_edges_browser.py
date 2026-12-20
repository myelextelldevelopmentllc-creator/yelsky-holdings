"""Loopback-only browser coverage for the opt-in bilateral Census flow graph."""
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


class PartnerEdgesBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_bilateral_flow_graph(self):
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
            page.goto(origin + "#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            panel = page.locator("#country-edges")
            panel.get_by_text("Trade dependencies", exact=False).click()
            box = panel.locator("#us-census-goods")
            box.locator(":scope > summary").click()
            box.get_by_role("button", name="Inspect bilateral flows").click()
            graph = box.locator("#us-census-bilateral-graph")
            partner = graph.get_by_label("Focal partner")
            partner.select_option(label="Mexico")
            expect(graph.get_by_role("status")).to_contain_text("United States → Mexico")
            expect(graph.locator("svg")).to_have_attribute("role", "img")
            expect(graph.locator("tbody tr")).to_have_count(2)
            expect(graph.locator("tbody tr").first).to_contain_text("United States → Mexico")
            expect(graph.locator("tbody tr").first.locator("a")).to_have_attribute(
                "href", "https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf#page=57")
            graph.get_by_role("button", name="Reverse direction").click()
            expect(graph.locator("tbody tr").first).to_contain_text("Mexico → United States")
            expect(graph.locator("tbody tr").first).to_contain_text("387,158.9")
            box.get_by_role("button", name="Compare Taiwan reports").click()
            expect(partner).to_have_value("Taiwan")
            expect(graph.locator("table").last).to_contain_text("+850.8")
            expect(graph.locator("table").last).to_contain_text("-170.9")
            box.get_by_label("Trade year").select_option("2025")
            box.get_by_label("Trade period").select_option("ytd")
            expect(partner).to_have_value("Taiwan")
            expect(graph.locator("table").last).to_contain_text("+4,941.7")
            expect(graph.locator("table").last).to_contain_text("-4,842.4")
            cutoff = box.get_by_label("Census publication cutoff")
            cutoff.fill("2026-12-07")
            expect(graph.locator("a, table, svg")).to_have_count(0)
            cutoff.fill("2026-12-08")
            expect(partner).to_have_value("Taiwan")
            graph.get_by_role("button", name="Return to United States").click()
            expect(graph).to_be_hidden()
            expect(graph.locator("table")).to_have_count(0)
            expect(box.get_by_role("button", name="Inspect bilateral flows")).to_be_focused()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
