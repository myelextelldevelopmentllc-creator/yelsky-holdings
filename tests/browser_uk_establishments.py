"""Verify Companies House establishment pairings on generated local reports."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.report import build_report
from test_research import ResearchTests
from test_uk_public_selection_browser import Quiet

REGISTER = "https://find-and-update.company-information.service.gov.uk/company/"


def check(browser, origin, width):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, blocked = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        blocked.append(route.request.url)
        route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin+"26/#identity")
        page.wait_for_function("window.yelskyReportReady === true")
        panel = page.locator("#uk-establishments")
        private = page.locator("#uk-screen")
        private.get_by_label("Company selection").select_option("2026-12-26")
        expect(private.locator("tbody tr")).to_have_count(9)
        expect(panel.locator("tbody tr")).to_have_count(0)
        blocked.clear()
        panel.locator("summary").click()
        query = panel.get_by_label("Company or establishment")
        country = panel.get_by_label("Incorporated in")
        status = panel.get_by_label("Establishment status")
        reset = panel.get_by_text("Reset establishment filters")
        companies = panel.get_by_role("region", name="Overseas companies on the UK register").locator("tbody tr")
        branches = panel.get_by_role("region", name="UK establishments", exact=True).locator("tbody tr")
        expect(companies).to_have_count(3)
        expect(branches).to_have_count(4)
        expect(panel.get_by_role("status")).to_contain_text("4 of 4 UK establishments · 3 overseas companies")
        expect(panel.get_by_role("status")).to_contain_text("2026-12-26")
        expect(panel).to_contain_text("a subsidiary, a joint venture or ownership")
        expect(panel.locator("a[href*='nationalarchives.gov.uk']")).to_have_attribute(
            "href", "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
        assert panel.locator("a").evaluate_all(
            "a => a.every(x => x.target === '_blank' && x.rel === 'noopener noreferrer')")
        for term in ("br027290", "FC042172", "417447788", "CEM 10 SAL", "CEM 10 SAGL"):
            query.fill(term)
            expect(companies).to_have_count(1)
            expect(branches).to_have_count(1)
            expect(companies).to_contain_text("CEM 10 SAGL")
            expect(branches).to_contain_text("CEM 10 SAL")
            expect(panel).to_contain_text("names differ")
            expect(companies.locator("a")).to_have_attribute("href", REGISTER+"FC042172")
            expect(branches.locator("a").first).to_have_attribute("href", REGISTER+"BR027290")
            expect(branches.locator("a").last).to_have_attribute("href", REGISTER+"FC042172/ukestablishments")
        status.select_option("Closed")
        expect(panel).to_contain_text("No matching establishment")
        expect(panel.locator("table")).to_have_count(0)
        expect(panel.locator("a[href*='FC042172']")).to_have_count(0)
        reset.click()
        country.select_option("United States")
        expect(companies).to_have_count(1)
        expect(companies).to_contain_text("Active")
        expect(companies).to_contain_text("Not supplied")
        expect(branches).to_have_count(2)
        expect(branches.first).to_contain_text("BR000818")
        expect(branches.last).to_contain_text("BR025038")
        status.select_option("Closed")
        expect(branches).to_have_count(1)
        expect(branches.locator("td").nth(5)).to_have_text("Unknown")
        expect(companies).to_contain_text("Active")
        status.select_option("Open")
        expect(companies).to_contain_text("1965-06-01")
        expect(branches).to_contain_text("2022-10-14")
        expect(branches).not_to_contain_text("1965-06-01")
        reset.click()
        query.fill("7436")
        expect(companies).to_contain_text("Guernsey")
        expect(companies).to_contain_text("Converted / Closed")
        expect(companies.locator("td").nth(4)).to_have_text("2026-05-21")
        expect(branches.locator("td").nth(5)).to_have_text("2026-05-05")
        expect(branches.locator("td").nth(6)).to_contain_text("OSDS01 · 2026-05-21")
        expect(branches.locator("a").last).to_have_attribute("href", REGISTER+"FC036868/filing-history")
        expect(private.locator("tbody tr")).to_have_count(9)
        expect(private).not_to_contain_text("WATERFORD")
        panel.locator("summary").click()
        expect(query).to_have_value("")
        expect(panel.locator("tbody tr")).to_have_count(0)
        panel.locator("summary").click()
        expect(branches).to_have_count(4)
        query.fill("BR021956")
        page.evaluate("location.hash='desk'")
        expect(query).to_have_value("")
        expect(panel.locator("tbody tr")).to_have_count(0)
        assert "BR021956" not in page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        assert not blocked, blocked
        if width == 1280:
            page.goto(origin+"25/#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            expect(panel).to_have_count(0)
            expect(private).to_be_visible()
            expect(page.locator("a[href*='FC036868']")).to_have_count(0)
        assert not errors, errors
        print(width, "UK company and establishment links, source dates, scope and isolation passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        for day in ("25", "26"):
            target = folder / day
            target.mkdir(parents=True)
            build_report(case.db, target / "index.html", "2026-12-"+day, external_data=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
                    for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
                        check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    main()
