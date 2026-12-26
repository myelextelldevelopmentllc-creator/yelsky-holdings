"""Use the published concentration disclosures independently of private review state."""
import csv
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


class ReportedDependenciesBrowser(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_reported_disclosures(self):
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
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(10000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(origin) else route.abort())
        try:
            page.goto(origin+"#exposure")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#reported-dependencies")
            panel.locator(":scope > summary").click()
            expect(panel).to_contain_text("13 observations in 8 annual filings")
            expect(panel.locator('input[type="file"]')).to_have_count(0)
            issuer = panel.get_by_label("Reporting issuer")
            issuer.select_option("0001133421")
            expect(panel).to_contain_text("86.36%")
            expect(panel).to_contain_text("Review rounding difference")
            expect(panel).to_contain_text("Reported 87%")
            expect(panel.locator("tbody tr")).to_have_count(2)
            expect(panel).to_contain_text("Filed shares -3 pp")
            expect(panel).to_contain_text("Amount ratios -2.50 pp")
            expect(panel).to_contain_text("Group sales -253 · total +921 USD m")
            expect(panel).to_contain_text("Review prior rounding difference")
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            panel.locator("tbody summary").first.click()
            expect(panel.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1133421/000113342126000003/noc-20251231.htm")
            panel.get_by_text("Prior 2024-12-31 · reported 87%").click()
            expect(panel.get_by_text("Prior statement ↗")).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1133421/000113342125000006/noc-20241231.htm")
            cutoff = panel.get_by_label("Filings before")
            save = panel.get_by_text("Export disclosures")

            def export():
                with page.expect_download() as download:
                    save.click()
                with download.value.path().open(encoding="utf-8-sig", newline="") as fh:
                    return list(csv.DictReader(fh))

            baseline = export()
            self.assertEqual(len(baseline), 2)
            self.assertEqual(baseline[0]["Prior 10-K"], baseline[1]["Form 10-K"])
            self.assertEqual(baseline[0]["Prior index"], baseline[1]["Index"])
            self.assertEqual(baseline[0]["Change in filed shares (pp)"], "-3")
            self.assertAlmostEqual(float(baseline[0]["Change in amount ratios (pp)"]),
                                   3518300 / 41954 - 3543600 / 41033)
            self.assertEqual(baseline[0]["Prior rounding difference"], "Review")
            cutoff.fill("2026-01-27")
            expect(panel.locator("tbody tr")).to_have_count(1)
            expect(panel).not_to_contain_text("Reported 84%")
            expect(panel.locator('a[href*="000113342126000003"]')).to_have_count(0)
            early = export()
            self.assertEqual(len(early), 1)
            self.assertNotIn("noc-20251231", str(early))
            self.assertFalse(early[0]["Prior 10-K"])
            self.assertFalse(early[0]["Change in filed shares (pp)"])
            cutoff.fill("2026-01-28")
            expect(panel).to_contain_text("Filed shares -3 pp")
            issuer.select_option("0000936468")
            expect(panel.locator("tbody tr")).to_have_count(2)
            expect(panel).to_contain_text("73% less 65% = +8 pp outside Defense")
            cutoff.fill("2026-01-29")
            expect(panel.locator('a[href*="000162828026004195"]')).to_have_count(0)
            cutoff.fill("2026-01-30")
            expect(panel.locator("tbody tr")).to_have_count(4)
            expect(panel).to_contain_text("72% less 63% = +9 pp outside Defense")
            expect(panel).to_contain_text("Denominator label changed")
            expect(panel).not_to_contain_text("Filed shares -")
            lockheed = export()
            self.assertEqual([r["US government less defense (derived pp)"] for r in lockheed], ["9", "", "8", ""])
            self.assertTrue(all(not r["Change in filed shares (pp)"] for r in lockheed))
            self.assertFalse(any("Northrop" in str(r) for r in lockheed))
            cutoff.fill("2026-12-20")
            issuer.select_option("0000929008")
            panel.get_by_label("Focus").select_option("procurement")
            expect(panel).to_contain_text("Approx. 32%")
            expect(panel).to_contain_text("At most 6%")
            expect(panel.locator("tbody tr")).to_have_count(2)
            expect(panel.locator("tbody")).to_contain_text("WESCO International")
            expect(panel.locator("tbody")).not_to_contain_text("Northrop")
            with page.expect_download() as download:
                panel.get_by_text("Export disclosures").click()
            with download.value.path().open(encoding="utf-8") as fh:
                rows = list(csv.reader(fh))
            self.assertEqual(len(rows), 3)
            self.assertEqual(rows[-1][7:9], ["ceiling", "6"])
            self.assertTrue(all(len(row) == 18 for row in rows))
            expect(panel).not_to_contain_text("Government sales · annual change")
            cutoff.fill("2026-02-13")
            expect(panel).not_to_contain_text("WESCO")
            cutoff.fill("2024-10-24")
            expect(panel.locator("a")).to_have_count(0)
            expect(panel.get_by_text("Export disclosures")).to_be_disabled()
            cutoff.fill("2099-01-01")
            expect(panel.locator("table")).to_have_count(0)
            expect(panel.get_by_text("Export disclosures")).to_be_disabled()
            expect(page.locator("#exposure-graph")).to_be_hidden()
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            self.assertEqual(errors, [])
        finally:
            page.close()
