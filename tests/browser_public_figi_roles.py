"""Exercise the local public FIGI checker on both sides of the December review."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.report import build_report
from test_research import ResearchTests


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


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
        desk = page.locator("#identifier-desk")
        toggle = desk.get_by_role("button", name="Check FIGI roles", exact=True)
        group = desk.locator("#public-figi-roles")
        rows = group.locator("tbody tr")
        status = group.get_by_role("status")
        instrument = group.get_by_label("Instrument FIGI")
        composite = group.get_by_label("Composite FIGI")
        share_class = group.get_by_label("Share class FIGI")
        submit = group.get_by_role("button", name="Check identifiers")
        clear = group.get_by_role("button", name="Clear FIGI fields")
        batch = page.locator("#bulk-match")
        ticker = batch.get_by_label("Ticker column")
        desk.locator(":scope > summary").click()
        expect(group).to_be_hidden()
        expect(rows).to_have_count(0)
        expect(ticker).to_have_value("")
        blocked.clear()
        toggle.click()
        expect(toggle).to_have_attribute("aria-expanded", "true")
        expect(rows).to_have_count(9)
        expect(status).to_contain_text("OpenFIGI reviewed 2026-12-26")
        expect(group).to_contain_text("cannot establish assignment")
        expect(group.locator("a[href='https://www.openfigi.com/api/documentation']")).to_have_count(5)
        expect(group.locator("a[href='https://www.openfigi.com/about/faq']")).to_have_count(1)
        expect(group.locator("a[href='https://www.openfigi.com/docs/terms-of-service']")).to_have_count(1)
        links = group.locator("a[href*='/id/']")
        assert links.evaluate_all("list => list.map(x => x.href)") == [
            "https://www.openfigi.com/id/"+value
            for value in ("BBG000BLNNH6", "BBG00W5FR2T5", "BBG01X4QY3R1", "BBG01J1GXZF0", "BBG000H4FSM0")]
        assert group.locator("a").evaluate_all(
            "list => list.every(x => x.target === '_blank' && x.rel === 'noopener noreferrer')")
        assert rows.nth(3).locator("td").all_text_contents()[:3] == [
            "BBG009R4CLR3", "Null in example", "Null in example"]
        assert rows.last.locator("td").all_text_contents()[:3] == [
            "BBG000H4FSM0", "Not shown", "Not shown"]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
        region = group.get_by_role("region", name="FIGI roles and sources")
        region.focus()
        expect(region).to_be_focused()
        if width <= 390:
            expect(status).to_contain_text("Scroll across")
            region.press("ArrowRight")
            page.wait_for_function("document.querySelector('#public-figi-roles [role=region]').scrollLeft > 0")
            region.press("Tab")
            expect(rows.first.locator("a").first).to_be_focused()
            expect(rows.first.locator("a").first).to_be_in_viewport()
        share_class.fill(" bbg001s5s399 ")
        expect(rows).to_have_count(0)
        share_class.press("Enter")
        expect(rows).to_have_count(3)
        expect(status).to_contain_text("3 of 9")
        instrument.fill("BBG000BLNNH6")
        composite.fill("BBG000BLNNH6")
        submit.click()
        expect(rows).to_have_count(1)
        expect(status).to_contain_text("more than one role")
        expect(rows.first.locator("a")).to_have_count(2)
        composite.fill("BBG000NRMD01")
        expect(rows).to_have_count(0)
        submit.click()
        expect(status).to_contain_text("Different value in the selected source for composite")
        expect(rows).to_have_count(0)
        composite.fill("BBG000NRMD02")
        submit.click()
        expect(status).to_contain_text("Check digit mismatch")
        expect(composite).to_have_attribute("aria-invalid", "true")
        expect(rows).to_have_count(0)
        clear.click()
        expect(composite).to_have_value("")
        expect(rows).to_have_count(9)
        instrument.fill("BBG009R4CLR3")
        share_class.fill("BBG001S5S399")
        submit.click()
        expect(status).to_contain_text("Assignment remains unknown")
        expect(status).not_to_contain_text("Different value")
        clear.click()
        instrument.fill("BBG000BLNQ16")
        submit.click()
        expect(status).to_contain_text("Format and check digit passed")
        expect(status).to_contain_text("No matching roles")
        expect(rows).to_have_count(0)
        expect(group.locator("a[href*='BBG000BLNQ16']")).to_have_count(0)
        assert "BBG000BLNQ16" not in page.url
        assert not page.evaluate("JSON.stringify([localStorage, sessionStorage]).includes('BBG000BLNQ16')")
        instrument.fill("BBG000BLNQ16-extra")
        submit.click()
        expect(status).to_contain_text("12-character FIGI")
        expect(rows).to_have_count(0)
        expect(ticker).to_have_value("")
        expect(batch.get_by_role("checkbox", include_hidden=True)).to_be_disabled()
        expect(desk.get_by_label("Authorized candidate file")).to_be_hidden()
        expect(desk.get_by_label("SEC ticker or CIK")).to_have_value("")
        toggle.click()
        expect(group).to_be_hidden()
        expect(instrument).to_have_value("")
        toggle.click()
        expect(rows).to_have_count(9)
        instrument.fill("BBG000BLNNH6")
        desk.locator(":scope > summary").click()
        expect(instrument).to_have_value("")
        expect(rows).to_have_count(0)
        desk.locator(":scope > summary").click()
        toggle.click()
        composite.fill("BBG000NHN304")
        submit.click()
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("BBG000NHN466")
        page.evaluate("location.hash='desk'")
        expect(composite).to_have_value("")
        expect(rows).to_have_count(0)
        expect(group).to_be_hidden()
        assert not blocked, blocked
        if width == 1280:
            page.goto(origin+"25/#identity")
            page.wait_for_function("window.yelskyReportReady === true")
            desk.locator(":scope > summary").click()
            toggle.click()
            expect(status).to_contain_text("Format checks only")
            expect(rows).to_have_count(0)
            instrument.fill("BBG000BLNNH6")
            submit.click()
            expect(status).to_contain_text("Format and check digit passed")
            expect(rows).to_have_count(0)
            expect(links).to_have_count(0)
            expect(status).not_to_contain_text("2026-12-26")
        assert not errors, errors
        print(width, "FIGI roles, provenance, cutoff, input isolation and clearing passed", flush=True)
    finally:
        page.close()


def main():
    case = ResearchTests()
    case.setUp()
    try:
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        folder = case.path / "site"
        for date in ("25", "26"):
            target = folder / date
            target.mkdir(parents=True)
            build_report(case.db, target / "index.html", "2026-12-"+date, external_data=True)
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
