"""Check published update comparison, screen transitions and private separation."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback report")
archive = "--archive" in sys.argv
endpoint = url + "world-indicators.json"
exports = "TX.VAL.MRCH.CD.WT"


def batch(new=False):
    numbers = {"CAN": 0, "USA": 3, "ITA": None, "FRA": 4}
    if new:
        numbers = {"CAN": 5, "USA": 0, "ITA": 2, "BEL": 0}
    return [[dict(sourceid="2", page=1, pages=1, total=4,
                  lastupdated="2026-01-02" if new else "2026-01-01"),
             [dict(countryiso3code=c, country=dict(value=c), indicator=dict(id=exports),
                   date="2025", value=v) for c, v in numbers.items()]]]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        calls, errors = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

        def receive(route):
            calls.append(route.request.url)
            if archive:
                return route.continue_()
            return route.fulfill(json=batch(len(calls) == 2))

        page.route(endpoint, receive)
        page.goto(url+"#desk", wait_until="domcontentloaded")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click(timeout=60000)
        status = page.locator("#economy-status")
        expect(status).to_contain_text("World Bank WDI", timeout=40000)
        page.locator("#economy-indicator").select_option(exports)
        page.locator("#economy-year").select_option("2025")
        search = page.locator("#economy-search")
        search.fill("CAN")
        diff = page.locator("#economy-updates")
        expect(diff).to_be_hidden()
        reload_data = page.locator("#economy-official")
        reload_data.click()
        expect(diff).to_be_visible(timeout=40000)
        expect(diff).to_contain_text("1 reported pair" if archive else "1 difference")
        expect(search).to_have_value("CAN")
        rows = diff.locator("tbody tr")
        if archive:
            expect(diff).to_contain_text("2026-12-16 → 2026-12-16")
            expect(diff).to_contain_text("0 differences")
        else:
            expect(rows.first.locator("td")).to_have_text(["CAN", "0", "5", "Value changed"])
            search.fill("FRA")
            expect(rows.first.locator("td")).to_have_text(["FRA", "4", "Absent", "Row absent"])
        search.fill("")
        expect(rows).to_have_count(0 if archive else 5)
        page.locator("#economy-screen-series-0").select_option(exports)
        page.locator("#economy-screen-value-0").fill("2")
        page.locator("#economy-screen-run").click()
        changes = page.locator("table[aria-label='WDI threshold transitions'] tbody tr")
        expect(changes).to_have_count(0 if archive else 4)
        if not archive:
            expect(changes.first.locator("td")).to_have_text(
                ["CAN", "Outside", "Match", "0 · 2026-01-01", "5 · 2026-01-02"])
            expect(changes.nth(1).locator("td").nth(2)).to_have_text("Missing")
            reload_data.click()
            expect(status).to_contain_text("Previous valid batch retained")
            expect(rows).to_have_count(5)
            expect(changes).to_have_count(4)
            page.locator("#economy-screen-value-0").fill("1")
            expect(changes).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#global-economy > details > summary").click()
        page.locator("#economy-rights").check()
        page.locator("#economy-import").set_input_files(dict(
            name="private.json", mimeType="application/json", buffer=json.dumps(batch()[0]).encode()))
        expect(status).to_contain_text("Imported 4")
        expect(diff).to_be_hidden()
        expect(diff).to_be_empty()
        reload_data.click()
        expect(status).to_contain_text("World Bank WDI", timeout=40000)
        expect(diff).to_be_hidden()
        page.locator("#economy-clear").click()
        expect(diff).to_be_empty()
        assert not errors, errors
        assert len(calls) == (3 if archive else 4)
        print(width, "archive" if archive else "fixture", "WDI differences, thresholds and privacy passed")
        page.close()
    browser.close()
