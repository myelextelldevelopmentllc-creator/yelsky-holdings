"""Search on-page SEC sources, then isolate an optional private library."""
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


class BrainConceptBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_public_and_private_search(self):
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
            page.goto(origin+"#brain")
            page.wait_for_function("window.yelskyReportReady === true")
            query = page.locator("#brain-query")
            mode = page.locator("#brain-search-scope")
            cutoff = page.locator("#brain-search-before")
            results = page.locator("#brain-results")
            expect(mode).to_have_value("filings")
            query.fill("Who competes with PepsiCo?")
            expect(results.locator("article")).to_have_count(2)
            expect(results.locator("article").first).to_contain_text("The Coca-Cola Company")
            expect(results.locator('a[href*="ko-20251231.htm"]')).to_have_count(1)
            cutoff.fill("2026-02-20")
            expect(results.locator("article")).to_have_count(1)
            expect(results.locator('a[href*="ko-20251231.htm"]')).to_have_count(0)
            cutoff.fill("2026-02-03")
            expect(results).to_contain_text("Insufficient dated evidence")
            cutoff.fill("2026-12-20")
            query.fill("Which accounting firm did Groupon hire?")
            expect(results).to_contain_text("Deloitte & Touche LLP")
            query.fill("Bitcoin holdings")
            expect(results.locator("article")).to_have_count(3)
            expect(results.locator('input[type="checkbox"]')).to_have_count(0)
            cutoff.fill("")
            expect(results.locator("a")).to_have_count(0)
            cutoff.fill("2026-12-20")
            library = {"format": "yelsky-brain-pilot-v1", "passages": [
                {"document_id": "demo", "title": "Private example", "chunk_id": "demo:1",
                 "source_path": "local.txt", "text": "Test-only capital expenditures tag.",
                 "publication_date": "2025-05-01"},
                {"document_id": "demo", "title": "Private example", "chunk_id": "demo:2",
                 "source_path": "local.txt", "text": "Undated capital expenditures fixture."}]}
            page.locator("#brain-import").set_input_files({
                "name": "local.json", "mimeType": "application/json",
                "buffer": json.dumps(library).encode()})
            expect(mode).to_have_value("keywords")
            query.fill("capital expenditures")
            expect(results.locator("article")).to_have_count(2)
            query.fill("pend")
            expect(results.locator("article")).to_have_count(2)
            mode.select_option("words")
            expect(results.locator("article")).to_have_count(0)
            query.fill("expenditures tag")
            expect(results.locator("article")).to_have_count(1)
            expect(results).to_contain_text("2025-05-01")
            mode.select_option("concepts")
            query.fill("capex")
            expect(results.locator("article")).to_have_count(1)
            expect(results).to_contain_text("demo:1")
            expect(results.get_by_role("checkbox")).to_have_count(1)
            cutoff.fill("2025-05-01")
            expect(results).to_contain_text("Insufficient dated evidence")
            cutoff.fill("2026-12-20")
            mode.select_option("filings")
            query.fill("Bitcoin holdings")
            expect(results.locator("article")).to_have_count(3)
            expect(results).not_to_contain_text("Private example")
            mode.select_option("keywords")
            query.fill("expenditures")
            library["passages"][1]["chunk_id"] = "demo:1"
            page.locator("#brain-import").set_input_files({
                "name": "ambiguous.json", "mimeType": "application/json",
                "buffer": json.dumps(library).encode()})
            expect(page.locator("#brain-status")).to_contain_text("Unsupported research index")
            expect(results.locator("article")).to_have_count(0)
            expect(page.locator("#brain-sources button")).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
