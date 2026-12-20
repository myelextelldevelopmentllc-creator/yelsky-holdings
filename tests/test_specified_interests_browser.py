"""Check public specified holdings, cutoffs and export without an analyst file."""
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


class SpecifiedInterestsBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_specified_interests(self):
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
            page.goto(origin+"#investments")
            page.wait_for_function("window.yelskyReportReady === true")
            box = page.locator("#specified-investments")
            box.locator("summary").click()
            expect(box.locator("tbody tr")).to_have_count(37)
            search = box.get_by_label("Find investment")
            search.fill("Bridgestone")
            expect(box.locator("tbody tr")).to_contain_text("No specified shares")
            search.fill("Mazda")
            expect(box.locator("tbody tr")).to_have_count(1)
            expect(box).to_contain_text("31,928,500")
            expect(box).to_contain_text("33,174")
            expect(box.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1094517/000119312526273320/d175179dex991.htm")
            box.get_by_label("Governance history").select_option("history")
            expect(box.locator("tbody tr")).to_have_count(3)
            day = box.get_by_label("Governance filings through")
            day.fill("2026-06-16")
            expect(box.locator("tbody tr")).to_have_count(2)
            expect(box).not_to_contain_text("33,174")
            save = box.get_by_role("button", name="Export specified shares")
            with page.expect_download() as pending:
                save.click()
            data = pending.value.path().read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(data), 3)
            self.assertIn("Mazda Motor Corporation", data[1])
            self.assertNotIn("0001193125-26-273320", "".join(data))
            search.fill("Pony AI")
            expect(box).to_contain_text("Omitted")
            box.get_by_label("Holding scope").select_option("mutual")
            expect(save).to_be_disabled()
            expect(box.locator("a, table")).to_have_count(0)
            search.fill("")
            expect(box.locator("tbody tr")).to_have_count(45)
            day.fill("2024-06-24")
            expect(box.locator("a, table")).to_have_count(0)
            expect(save).to_be_disabled()
            expect(box).to_contain_text("No archived")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
