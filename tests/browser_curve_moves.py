"""Compare Treasury dates on loopback. Pass a local checked series JSON as argument two."""
import csv
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use the local Graphite fixture.")
endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
archive = len(sys.argv) > 2
packet = json.loads(Path(sys.argv[2]).read_text()) if archive else {
    "checked": "2026-09-10T13:00:00Z",
    "series": {
        "t3m": [["2026-09-04", 4.23], ["2026-09-08", 4.31], ["2026-09-09", 4.22]],
        "t2y": [["2026-09-04", 4.31], ["2026-09-08", 4.41], ["2026-09-09", 4.31]],
        "t10y": [["2026-09-04", 4.31], ["2026-09-08", 4.32], ["2026-09-09", 4.33]],
        "t30y": [["2026-09-04", 4.25], ["2026-09-09", 4.13]],
        "fedFunds": [["2026-09-06", 4.0], ["2026-09-08", 4.25]],
    },
}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, calls = [], []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

        def reply(route):
            calls.append(route.request)
            assert "authorization" not in route.request.headers
            route.fulfill(json=packet, headers={"Access-Control-Allow-Origin": "*"})

        page.route(endpoint, reply)
        page.goto(url+"#desk")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#curve-moves")
        panel.locator("summary").click()
        expect(panel.locator("input[type=file]")).to_have_count(0)
        earlier = panel.get_by_label("Earlier observation")
        later = panel.get_by_label("Later observation")
        expect(earlier.locator("option")).to_have_count(6 if archive else 3)
        expect(earlier).to_have_value("2026-12-16" if archive else "2026-09-08")
        expect(later).to_have_value("2026-12-17" if archive else "2026-09-09")
        rows = panel.locator("table").first.locator("tbody tr")
        spreads = panel.locator("table").last.locator("tbody tr")
        expect(rows).to_have_count(5)
        expect(spreads).to_have_count(6)
        expect(rows.nth(2).locator("a")).to_have_attribute("href", "https://fred.stlouisfed.org/series/DGS10")
        expect(spreads.first.locator("td")).to_have_text(
            ["10Y − 2Y", "+19", "+18", "-1", "Positive", "Positive"] if archive else
            ["10Y − 2Y", "-9", "+2", "+11", "Inverted", "Positive"])
        if not archive:
            expect(spreads.nth(2).locator("td")).to_have_text(
                ["30Y − 10Y", "—", "-20", "—", "Unavailable", "Inverted"])
        export = panel.get_by_role("button", name="Export curve CSV")
        with page.expect_download() as download:
            export.click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
            records = list(csv.DictReader(stream))
        assert len(records) == 11
        assert records[5]["Series"] == "DGS10" and records[5]["Subtract series"] == "DGS2"
        assert records[5]["Change bp"] == ("-1" if archive else "11")
        assert records[3]["From"] == ("5.3" if archive else "")
        assert records[7]["Change bp"] == ("-1" if archive else "")
        assert records[0]["Checked UTC"].startswith(packet["checked"][:19])
        assert records[0]["From date"] == earlier.input_value() and records[0]["To date"] == later.input_value()
        earlier.select_option(later.input_value())
        expect(export).to_be_disabled()
        expect(panel.locator("table")).to_have_count(0)
        earlier.select_option(index=0)
        expect(spreads.first.locator("td").nth(3)).to_have_text("+3" if archive else "+2")
        expect(export).to_be_enabled()
        for wrapper in panel.locator(".tablewrap").all():
            assert wrapper.evaluate("el=>el.scrollWidth<=el.clientWidth")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        group = page.get_by_label("Indicator group", exact=True)
        group.select_option(label="Energy")
        expect(panel).to_be_hidden()
        group.select_option(label="Rates and money")
        expect(panel).to_be_visible()
        assert len(calls) == 1
        page.route(endpoint, lambda r: r.abort())
        page.locator("#load-series").click()
        expect(page.locator("#official-series")).to_contain_text("Indicator refresh unavailable")
        expect(panel).to_be_hidden()
        expect(export).to_have_count(0)
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "yields, slopes, gaps, export and reset passed", flush=True)
        page.close()
    browser.close()
