"""Check dated register selections and isolation from local and connected data."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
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


class UKPublicSelection(unittest.TestCase):
    @unittest.skipUnless(sync_playwright, "requires UI dependencies")
    def test_register_selection(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        for day in ("26", "25", "19"):
            target = folder / day
            target.mkdir(parents=True)
            build_report(case.db, target / "index.html", "2026-12-"+day, external_data=True)
        with sync_playwright() as pw:
            chromium = which("chromium") or pw.chromium.executable_path
            if not Path(chromium).exists():
                self.skipTest("requires Playwright Chromium")
            with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    browser = pw.chromium.launch(executable_path=chromium)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                        with self.subTest(width=width):
                            self.check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
                finally:
                    server.shutdown()
                    thread.join()

    def check(self, browser, origin, width):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, calls = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(15000)

        def intercept(route):
            request = route.request
            if request.url.startswith(origin):
                return route.continue_()
            if request.url.endswith("/uk-register"):
                headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type"}
                if request.method == "OPTIONS":
                    return route.fulfill(status=204, headers=headers)
                calls.append(request.post_data_json)
                return route.fulfill(headers=headers, json={"checked": 1782864000000, "profile": {
                    "name": "Selected fixture", "id": "SC000001", "sic": ["01110"], "formed": "2014-03-01",
                    "type": "ltd", "status": "active", "jurisdiction": "scotland"}})
            self.assertNotIn("LocalOnly", request.url + (request.post_data or ""))
            return route.abort()

        page.route("**/*", intercept)
        try:
            page.goto(origin+"26/#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            panel = page.locator("#uk-screen")
            selection = panel.get_by_label("Company selection")
            rows = panel.locator("tbody tr")
            query = panel.get_by_label("Name or number")
            view = panel.get_by_label("View", exact=True)
            reset = panel.get_by_text("Reset filters")
            expect(rows).to_have_count(0)
            expect(selection).to_have_value("")
            selection.select_option("2026-12-26")
            expect(panel).to_contain_text("10 profiles reviewed")
            expect(panel).to_contain_text("8 of 9 private companies have a last accounts period")
            expect(panel).to_contain_text("3 have a verified filing date")
            expect(panel).to_contain_text("9 of 9 private companies · 6 with missing fields · 1 other")
            expect(panel).to_contain_text("Excluded TESCO PLC")
            expect(panel.locator("a[href$='/00445790']")).to_have_count(1)
            expect(panel.locator("a[href*='nationalarchives.gov.uk']")).to_have_attribute(
                "href", "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/")
            expect(panel.get_by_text("Optional UK extract")).to_be_hidden()
            expect(panel.get_by_text("Clear list")).to_be_hidden()
            expect(rows).to_have_count(9)
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            query.fill("tesco")
            expect(rows).to_have_count(1)
            expect(rows.first).to_contain_text("00243011")
            view.select_option("periods")
            expect(rows.first).to_contain_text("2026-02-28")
            expect(rows.first).to_contain_text("2026-10-26")
            expect(rows.first.locator("a").last).to_have_attribute(
                "href", "https://find-and-update.company-information.service.gov.uk/company/00243011/filing-history")
            query.fill("00445790")
            expect(rows).to_have_count(0)
            reset.click()
            panel.get_by_label("Show gaps only").check()
            expect(rows).to_have_count(6)
            panel.get_by_label("Years since formation").select_option("new")
            expect(rows).to_have_count(1)
            view.select_option("periods")
            expect(rows.first).to_contain_text("SC886053")
            self.assertEqual(rows.first.locator("td").all_text_contents()[2:4], ["Unknown", "Unknown"])
            expect(rows.first).not_to_contain_text("2027")
            reset.click()
            panel.get_by_label("Jurisdiction").select_option("scotland")
            panel.get_by_label("SIC prefix").fill("931")
            panel.get_by_label("Legal form").select_option("Private guarantee · exempt")
            expect(rows).to_have_count(2)
            expect(rows.first).to_contain_text("SC259206")
            expect(rows.last).to_contain_text("SC334748")
            panel.get_by_label("Status", exact=True).select_option("dissolved")
            expect(rows).to_have_count(0)
            reset.click()
            query.fill("ni656008")
            expect(rows).to_have_count(1)
            expect(rows.first).to_contain_text("northern ireland")
            expect(rows.first).to_contain_text("2024-03-12")
            expect(rows.first.locator("a")).to_have_attribute(
                "href", "https://find-and-update.company-information.service.gov.uk/company/NI656008")
            view.select_option("events")
            expect(rows.locator("td")).to_have_text(["2024", "0", "1", "2018", "1", "0"])
            expect(panel).to_contain_text("security delisting")
            selection.select_option("2026-12-20")
            expect(view).to_have_value("companies")
            expect(query).to_have_value("")
            expect(rows).to_have_count(2)
            expect(panel).not_to_contain_text("TESCO")
            expect(panel.locator("a[href$='/NI656008']")).to_have_count(0)
            expect(panel).to_contain_text("2 of 2 private companies · 0 with missing fields · 0 other")
            selection.select_option("")
            expect(rows).to_have_count(0)
            expect(panel.get_by_text("Clear list")).to_be_visible()
            self.assertEqual(calls, [])
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"))
            if width == 1280:
                self.check_isolation(page, panel, selection, rows, calls)
                for day in ("25", "19"):
                    page.goto(origin+day+"/#identity")
                    page.wait_for_function("window.yelskyReportReady === true")
                    if day == "25":
                        expect(selection.locator("option")).to_have_count(2)
                        selection.select_option("2026-12-20")
                        expect(rows).to_have_count(2)
                        expect(panel).not_to_contain_text("2026-12-26")
                    else:
                        expect(selection).to_be_hidden()
                        expect(rows).to_have_count(0)
            self.assertEqual(errors, [])
        finally:
            page.close()

    def check_isolation(self, page, panel, selection, rows, calls):
        panel.get_by_text("Optional UK extract").click()
        panel.get_by_label("Extract date").fill("2026-06-10")
        upload = panel.get_by_label("Company extract")
        data = b"CompanyNumber,CompanyName,CompanyCategory\nSC259206,LocalOnly,ltd"
        upload.set_input_files({"name": "list.csv", "mimeType": "text/csv", "buffer": data})
        panel.get_by_text("Load CSV", exact=True).click()
        expect(rows.first).to_contain_text("LocalOnly")
        page.evaluate("() => { File.prototype.text = () => new Promise(done => { window.finishRead = done }) }")
        upload.set_input_files({"name": "slow.csv", "mimeType": "text/csv", "buffer": data})
        panel.get_by_text("Load CSV", exact=True).click()
        selection.select_option("2026-12-26")
        page.evaluate("() => window.finishRead('CompanyNumber,CompanyName,CompanyCategory\\n00000001,Stale,ltd')")
        expect(rows).to_have_count(9)
        expect(panel).not_to_contain_text("LocalOnly")
        expect(panel).not_to_contain_text("Stale")
        selection.select_option("")
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("LocalOnly")
        selection.select_option("2026-12-26")
        self.assertEqual(calls, [])
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        page.locator("#uk-query").fill("SC000001")
        page.get_by_text("Look up number", exact=True).click()
        page.get_by_text("Add to screener", exact=True).click()
        expect(selection).to_have_value("")
        expect(rows).to_have_count(2)
        expect(rows.last).to_contain_text("Selected fixture")
        selection.select_option("2026-12-26")
        expect(rows).to_have_count(9)
        expect(panel).not_to_contain_text("Selected fixture")
        page.evaluate("location.hash='desk'")
        expect(rows).to_have_count(0)
        page.evaluate("location.hash='identity'")
        expect(panel).to_be_visible()
        expect(selection).to_have_value("")
        expect(rows).to_have_count(0)
        self.assertFalse(page.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('LocalOnly')"))
        self.assertEqual(calls, [{"action": "profile", "value": "SC000001"}])
