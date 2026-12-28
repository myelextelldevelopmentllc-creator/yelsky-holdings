"""Exercise strict WDI publication checks and retained country exports on loopback."""
import csv
from shutil import which
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

POP, TRADE, GROWTH = "SP.POP.TOTL", "NE.TRD.GNFS.ZS", "NY.GDP.MKTP.KD.ZG"


def series(code, value):
    def row(iso, number):
        return {"countryiso3code": iso, "country": {"value": iso}, "indicator": {"id": code},
                "date": "2025", "value": number}

    return [{"sourceid": "2", "lastupdated": "2026-01-05", "page": 1, "pages": 1, "total": 3},
            [row("CAN", value), row("USA", None), row("WLD", 1)]]


def check(page, origin, width):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(30000)
    current = [series(POP, 12.5)]
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    endpoint = origin + "world-indicators.json"
    page.route(endpoint, lambda r: r.fulfill(json=current))
    page.goto(origin + "#desk", wait_until="domcontentloaded")
    page.get_by_role("button", name="MACRO · Economy", exact=True).click()
    status = page.locator("#economy-status")
    reload_data = page.locator("#economy-official")
    indicator = page.locator("#economy-indicator")
    export = page.locator("#economy-profile-export")

    def reload(batch, expected):
        current[:] = batch
        with page.expect_response(endpoint):
            reload_data.click()
        expect(reload_data).to_be_enabled()
        expect(status).to_contain_text(expected)

    expect(status).to_contain_text("snapshot unavailable")
    expect(indicator).to_be_disabled()
    expect(export).to_have_count(0)
    good = [series(POP, 12345), series(TRADE, 181.5), series(GROWTH, -2.5)]
    reload(good, "6 unique annual observations")
    indicator.select_option(POP)
    page.locator("#economy-country-a").select_option("CAN")
    page.locator("#economy-country-b").select_option("USA")
    page.locator("#economy-profile-year").select_option("2025")
    page.locator("#economy-profile-receipts > summary").click()

    def capture():
        with page.expect_download() as item:
            export.click()
        with item.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert {r["economy"] for r in rows} == {"CAN", "USA"}
        return {(r["economy"], r["indicator"]): r["end_value"] for r in rows}

    before = capture()
    assert before["CAN", POP] == "12345" and before["USA", POP] == ""
    assert before["CAN", TRADE] == "181.5" and before["CAN", GROWTH] == "-2.5"
    out_of_window = series(POP, 42)
    out_of_window[1][0]["date"] = "1900"
    bad_page = series(POP, 42)
    bad_page[0]["page"] = True
    for bad in ([series(POP, 1.5)], [series(TRADE, -0.01)], [series(GROWTH, 1e9)],
                [series(POP, 1e21)], [good[0], good[0]], [bad_page], [out_of_window]):
        reload(bad, "Previous valid batch retained")
        expect(indicator).to_have_value(POP)
        assert capture() == before
    reload([series(POP, 0), *good[1:]], "6 unique annual observations")
    assert capture()["CAN", POP] == "0"
    assert not errors, errors
    print(width, "initial refusal, seven refusals on reload, retained exports and zero passed", flush=True)


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    if urlsplit(url).hostname != "127.0.0.1" or not url.startswith("http://127.0.0.1:"):
        raise SystemExit("Supply a loopback report")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium") or pw.chromium.executable_path)
        for size in (320, 390, 1280, 1440, 1920, 2560, 3440):
            tab = browser.new_page(viewport={"width": size, "height": 970}, service_workers="block")
            try:
                check(tab, url, size)
            finally:
                tab.close()
        browser.close()
