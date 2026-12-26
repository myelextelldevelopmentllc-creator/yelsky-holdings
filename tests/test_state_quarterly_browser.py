"""BEA original state release comparisons in a built report."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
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


class StateQuarterlyBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_state_quarterly(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        with sync_playwright() as pw:
            path = shutil.which("chromium") or pw.chromium.executable_path
            if not Path(path).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch(executable_path=path)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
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
            page.goto(origin+"#desk")
            page.wait_for_function("window.yelskyReportReady === true")
            page.get_by_role("button", name="MACRO · Economy", exact=True).click()
            box = page.locator("#economic-accounts #state-quarterly")
            box.locator("summary").click()
            status = box.get_by_role("status")
            expect(status).to_contain_text("51 of 51")
            expect(box.locator("tbody tr")).to_have_count(52)
            expect(box.locator("tbody tr").nth(1)).to_contain_text("New York")
            expect(box).to_contain_text("revision")
            expect(box).not_to_contain_text("2026 Q3")
            clock = box.get_by_label("Eastern time")
            day = box.get_by_label("Regional releases through")
            day.fill("2026-09-30")
            clock.fill("08:29")
            expect(box).not_to_contain_text("2026 Q2")
            clock.fill("08:30")
            expect(box).to_contain_text("2026 Q2")
            expect(box).to_contain_text("retains +2.1%")
            area = box.get_by_label("State or DC")
            area.fill("ND")
            box.get_by_label("Regional measure").select_option("income")
            expect(box.locator("tbody tr")).to_have_count(2)
            expect(box.locator("tbody tr").last).to_contain_text("-8.9")
            expect(box.locator("a").last).to_have_attribute(
                "href", "https://www.bea.gov/sites/default/files/2026-09/gdp2q26-3rd.pdf#page=5")
            day.fill("2026-09-29")
            expect(box.locator("a")).to_have_count(2)
            expect(box).not_to_contain_text("2026 Q2")
            expect(box.locator("tbody tr").last).to_contain_text("+22.4")
            button = box.get_by_role("button", name="Export state series")
            with page.expect_download() as pending:
                button.click()
            data = pending.value.path().read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(data), 3)
            self.assertIn("North Dakota", data[-1])
            self.assertNotIn("2026-09-30", "".join(data))
            area.fill("missing")
            expect(button).to_be_disabled()
            area.fill("")
            box.get_by_label("State order").select_option("low")
            expect(box.locator("tbody tr").nth(1)).to_contain_text("Hawaii")
            day.fill("2026-04-08")
            expect(box.locator("a, table")).to_have_count(0)
            expect(button).to_be_disabled()
            expect(status).to_contain_text("No archived")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
