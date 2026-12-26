"""Follow selected public ownership observations on a generated loopback site."""
from datetime import date, timedelta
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


class PublicOwnershipBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_public_ownership_evidence(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        folder.mkdir()
        build_report(case.db, folder / "index.html", "2026-12-20", external_data=True)
        with sync_playwright() as pw:
            executable = pw.chromium.executable_path
            if not Path(executable).exists():
                executable = shutil.which("chromium")
            if not executable:
                self.skipTest("requires Chromium")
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
        errors, remote = [], []

        def local(route):
            if route.request.url.startswith(origin):
                return route.continue_()
            remote.append(route.request.url)
            route.abort()

        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", local)
        page.set_default_timeout(10000)
        try:
            page.goto(origin+"#exposure")
            page.wait_for_function("window.yelskyReportReady === true", timeout=45000)
            remote.clear()
            private = page.locator("#exposure-candidate")
            initial = private.inner_html()
            storage = page.evaluate('localStorage.getItem("yelsky.disclosed-relationship-review.v1")')
            panel = page.locator("#public-ownership-evidence")
            panel.locator(":scope > summary").focus()
            page.keyboard.press("Enter")
            expect(panel.get_by_role("status")).to_contain_text("14 observations · 6 SEC filings")
            expect(panel.locator('input[type="file"],button')).to_have_count(0)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            table = panel.get_by_role("region")
            if width <= 390:
                table.focus()
                page.keyboard.press("ArrowRight")
                page.wait_for_function("document.querySelector('#public-ownership-evidence .tablewrap').scrollLeft>0")

            cutoff = panel.get_by_label("SEC filings before")
            ceiling = cutoff.input_value()
            self.assertEqual(cutoff.get_attribute("max"), ceiling)
            filer = panel.get_by_label("Filer")
            topic = panel.get_by_label("Subject")
            kind = panel.get_by_role("combobox", name="Observation", exact=True)
            lines = panel.locator("tbody tr")
            filer.select_option("0001874178")
            topic.select_option("Mind Robotics")
            expect(lines).to_have_count(6)
            expect(lines.last).to_contain_text("31.2% · shares outstanding")
            expect(lines.last.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1874178/000187417826000066/rivn-20260930.htm")
            self.assertTrue(panel.locator("a").evaluate_all(
                """links => links.every(a => a.target === '_blank' && a.relList.contains('noopener') &&
                    a.relList.contains('noreferrer') && a.hostname === 'www.sec.gov')"""))
            for boundary, count, absent, present in [
                    ("2026-10-29", 5, "31.2%", "32.1%"),
                    ("2026-07-30", 4, "32.1%", "37.6%"),
                    ("2026-04-30", 2, "deconsolidated", "53.5%")]:
                cutoff.fill(boundary)
                expect(lines).to_have_count(count)
                expect(panel).not_to_contain_text(absent)
                expect(panel).to_contain_text(present)
            expect(panel.locator('a[href*="rivn-2026"]')).to_have_count(0)
            cutoff.fill("2026-02-13")
            expect(lines).to_have_count(2)
            expect(lines.first).to_contain_text("Equity · 2025-11")
            expect(lines.last).to_contain_text("Accounting · 2025-12-31")
            expect(lines.last.locator("td").first).to_have_text("2026-02-12")
            cutoff.fill("2026-05-01")
            kind.select_option("Accounting")
            expect(lines).to_have_count(2)
            expect(lines.last).to_contain_text("2026-03")
            expect(lines.last).to_contain_text("equity method")
            expect(lines.last.locator("a").last).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1874178/000187417826000035/0001874178-26-000035-index.htm")
            kind.select_option("Equity")
            topic.select_option("Rivian joint venture")
            expect(lines).to_have_count(2)
            expect(lines.first).to_contain_text("Rivian JV SPV, LLC")
            self.assertEqual(lines.locator("strong").all_text_contents(), ["50% · joint venture equity"] * 2)
            kind.select_option("Listing")
            expect(lines).to_have_count(2)
            expect(lines.locator("strong")).to_have_count(0)
            expect(lines.first).to_contain_text("Date unstated")
            filer.select_option("0001811210")
            expect(lines).to_have_count(1)
            expect(lines.first).to_contain_text("2025-12-31")
            expect(lines.first).to_contain_text("significant subsidiary")
            cutoff.fill("2026-02-24")
            expect(lines).to_have_count(1)
            expect(panel.get_by_role("status")).to_contain_text("Filters without eligible entries were cleared")
            expect(lines.first).to_contain_text("Supply agreement")
            expect(lines.first).to_contain_text("no ownership evidence")
            expect(panel.locator('a[href*="ex211"]')).to_have_count(0)
            cutoff.fill("2024-11-07")
            expect(panel).to_contain_text("No selected filing")
            expect(panel).not_to_contain_text("Lucid")
            expect(panel.locator("a")).to_have_count(0)
            for boundary in ((date.fromisoformat(ceiling) + timedelta(days=1)).isoformat(), ""):
                cutoff.fill(boundary)
                expect(lines).to_have_count(0)
                expect(panel.locator("option,a")).to_have_count(0)
            cutoff.fill(ceiling)
            expect(lines).to_have_count(14)
            self.assertEqual(private.inner_html(), initial)
            self.assertEqual(page.evaluate('localStorage.getItem("yelsky.disclosed-relationship-review.v1")'), storage)
            expect(page.locator("#exposure-export")).to_be_disabled()
            expect(page.locator("#exposure-graph")).to_be_hidden()
            self.assertFalse(remote, remote)
            self.assertFalse(errors, errors)
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
