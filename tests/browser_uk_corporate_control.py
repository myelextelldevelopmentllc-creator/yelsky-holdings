"""Follow company-only PSC entries and dated index events in local UK reports."""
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
    errors, blocked, downloads = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("download", lambda d: downloads.append(d.suggested_filename))
    page.set_default_timeout(20000)

    def intercept(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        blocked.append(True)
        route.abort()

    page.route("**/*", intercept)
    try:
        page.goto(origin+"26/#identity")
        page.wait_for_function("window.yelskyReportReady === true")
        panel = page.locator("#uk-corporate-control")
        private = page.locator("#uk-screen")
        private.get_by_label("Company selection").select_option("2026-12-26")
        expect(private.locator("tbody tr")).to_have_count(9)
        expect(panel.locator("tbody tr")).to_have_count(0)
        blocked.clear()
        panel.locator("summary").focus()
        page.keyboard.press("Enter")
        mode = panel.get_by_label("Control evidence")
        query = panel.get_by_label("Company or former name")
        role = panel.get_by_label("Match as")
        basis = panel.get_by_label("Control type")
        status = panel.get_by_label("PSC status")
        reset = panel.get_by_role("button", name="Reset control filters")
        term = panel.get_by_label("Company number, party or form")
        cutoff = panel.get_by_label("Filed through")

        def rows(name):
            return panel.get_by_role("region", name=name).locator("tbody tr")

        profiles = rows("Matching profiles at review")
        links = rows("Declared corporate links")
        extra = rows("Statements and exemptions")
        history = rows("Filed control events")

        def fits():
            assert panel.evaluate("""p=>document.documentElement.scrollWidth<=innerWidth+2 &&
                p.scrollWidth<=p.clientWidth+2 &&
                [...p.querySelectorAll("a")].every(a=>a.target==="_blank" && a.rel==="noopener noreferrer") &&
                [...p.querySelectorAll('[role=region]')].every(r=>r.tabIndex===0)""")

        expect(links).to_have_count(16)
        expect(extra).to_have_count(2)
        expect(panel.get_by_role("status")).to_contain_text("11 active · 5 ceased")
        expect(panel).to_contain_text("Companies House public register, reviewed 2026-12-26")
        expect(cutoff).to_be_hidden()
        expect(panel.locator("a[href*='gov.uk/government/publications/companies-house']")).to_have_count(1)
        expect(panel.locator("a[href*='nationalarchives.gov.uk']")).to_have_count(1)
        fits()

        query.fill("Hillards")
        expect(profiles).to_have_count(1)
        expect(profiles).to_contain_text("1929-10-16 – 1992-01-15")
        expect(links).to_have_count(3)
        role.select_option("subject")
        expect(links).to_have_count(1)
        expect(links.locator("a").first).to_have_attribute("href", REGISTER+"00445790")
        expect(links.locator("a").last).to_have_attribute(
            "href", REGISTER+"00243011/persons-with-significant-control")
        links.get_by_role("button", name="Explore 00445790 TESCO PLC", exact=True).click()
        expect(query).to_have_value("00445790")
        expect(extra).to_have_count(1)
        expect(extra).to_contain_text("From 2018-06-18")
        expect(extra).to_contain_text("UK regulated market")
        expect(role).to_have_value("")
        status.select_option("Ceased")
        expect(extra).to_have_count(0)
        expect(links).to_have_count(1)
        expect(links).to_contain_text("BOOKER GROUP LIMITED")
        expect(links).to_contain_text("2018-11-16")
        links.get_by_role("button", name="Explore 05145685 BOOKER GROUP LIMITED").click()
        expect(profiles).to_contain_text("BLUEHEATH HOLDINGS PLC")
        expect(links).to_have_count(2)
        basis.select_option("board")
        expect(links).to_have_count(1)
        expect(links).to_contain_text("Ceased")
        status.select_option("Active")
        expect(links).to_have_count(0)
        expect(panel).to_contain_text("No matching control records")
        reset.click()
        basis.select_option("Statement")
        expect(extra).to_have_count(1)
        expect(extra).to_contain_text("Notified 2017-05-10")
        expect(extra.locator("a").last).to_have_attribute(
            "href", REGISTER+"SC018375/persons-with-significant-control")
        expect(links).to_have_count(0)
        reset.click()
        mode.select_option("names")
        expect(profiles).to_have_count(16)
        expect(links).to_have_count(0)
        expect(role).to_be_hidden()
        expect(panel.get_by_role("status")).to_contain_text("21 former names")
        query.fill("Tesco Mobile Communications Limited")
        expect(profiles).to_have_count(2)
        expect(panel).to_contain_text("Several profiles match")
        expect(profiles.first).to_contain_text("2003-06-27 – 2003-08-04")
        profiles.first.get_by_role("button").click()
        expect(mode).to_have_value("register")
        expect(query).to_have_value("04780736")
        expect(links).to_have_count(3)
        expect(links.first.locator("a").first).to_have_attribute("href", REGISTER+"04780729")
        expect(links.first.locator("td").last).to_have_text("4780729")
        expect(links.first.locator("td").nth(3)).to_have_text(">25% to ≤50%")
        expect(links.first.locator("td").nth(4)).to_have_text("—")
        expect(links.last.locator("td").nth(3)).to_have_text("—")
        expect(links.last.locator("td").nth(4)).to_have_text(">25% to ≤50%")
        expect(panel).to_contain_text("omit a leading zero")
        basis.select_option("votes")
        expect(links).to_have_count(2)
        expect(links.first).to_contain_text("MOBILE SERVICES LIMITED")
        fits()
        reset.click()
        query.fill("14260962")
        expect(profiles).to_contain_text("Dissolved 2024-12-31")
        expect(links).to_contain_text("2023-09-26")
        query.fill("Clarepharm")
        panel.get_by_role("button", name="Review filings for 02940027").click()
        expect(mode).to_have_value("filings")
        expect(query).to_be_hidden()
        expect(query).to_have_value("")
        expect(term).to_have_value("02940027")
        expect(history).to_have_count(6)
        expect(history.first).to_contain_text("Change of details")
        expect(history.first).to_contain_text("2026-04-07")
        cutoff.fill("2026-03-05")
        expect(history).to_have_count(3)
        expect(panel).not_to_contain_text("Modern Pharma")
        expect(panel).not_to_contain_text("2024-04-12")
        expect(panel).not_to_contain_text("≥75%")
        expect(panel.locator("a[href*='persons-with-significant-control']")).to_have_count(0)
        term.fill("Modern Pharma")
        expect(history).to_have_count(0)
        expect(panel.locator("a[href*='/company/']")).to_have_count(0)
        cutoff.fill("2026-03-06")
        expect(history).to_have_count(1)
        expect(history).to_contain_text("2024-04-12")
        expect(history).to_contain_text("693")
        expect(history.locator("a")).to_have_attribute("href", REGISTER+"02940027/filing-history")
        term.fill("05145685")
        cutoff.fill("2018-11-28")
        expect(history).to_have_count(1)
        expect(history).to_contain_text("Tesco Plc")
        expect(history.locator("a")).to_have_attribute("href", REGISTER+"05145685/filing-history?page=3")
        expect(panel).not_to_contain_text("Tesco Holdings")
        cutoff.fill("2018-11-29")
        expect(history).to_have_count(3)
        expect(history.first).to_contain_text("Tesco Holdings Limited")
        expect(history.first).to_contain_text("2018-11-16")
        expect(history.first.locator("td").nth(5)).to_have_text("13")
        fits()
        for invalid in ("", "2026-12-27"):
            cutoff.fill(invalid)
            expect(history).to_have_count(0)
            expect(panel).to_contain_text("Choose a filing day")
        reset.click()
        expect(history).to_have_count(12)
        mode.select_option("register")
        expect(links).to_have_count(16)
        expect(term).to_have_value("")
        expect(private.locator("tbody tr")).to_have_count(9)
        expect(private).not_to_contain_text("CLAREPHARM")
        expect(page.locator("#uk-establishments tbody tr")).to_have_count(0)
        query.fill("NO_MATCH_PRIVATE_TEST")
        panel.locator("summary").click()
        expect(query).to_have_value("")
        expect(panel.locator("tbody tr")).to_have_count(0)
        panel.locator("summary").click()
        expect(links).to_have_count(16)
        mode.select_option("filings")
        term.fill("NO_MATCH_PRIVATE_TEST")
        page.evaluate("location.hash='desk'")
        expect(term).to_have_value("")
        expect(panel.locator("tbody tr")).to_have_count(0)
        assert "NO_MATCH_PRIVATE_TEST" not in page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        assert not blocked and not downloads
        if width in (390, 1440):
            page.goto(origin+"25/#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            expect(panel).to_have_count(0)
            expect(private).to_be_visible()
            expect(page.locator("a[href*='persons-with-significant-control']")).to_have_count(0)
        assert not errors, errors
        print(width, "corporate links, filings, name collisions, scope and local isolation passed", flush=True)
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
                widths = list(map(int, sys.argv[1:])) or [320, 390, 1280, 1440, 1920, 2560, 3440]
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
                    for width in widths:
                        check(browser, f"http://127.0.0.1:{server.server_port}/", width)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()
    finally:
        case.tearDown()


if __name__ == "__main__":
    main()
