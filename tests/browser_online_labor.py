"""Public series only. Optional second argument is a local published-series JSON receipt."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use the local financials fixture")
endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
archived = len(sys.argv) > 2
packet = json.loads(Path(sys.argv[2]).read_text()) if archived else {
    "checked": "2025-04-17T00:00:00Z",
    "series": {
        "openings": [["2025-01", 4], ["2025-02", 5], ["2025-03", 0]],
        "openingsRate": [["2025-01", 1], ["2025-03", 0]],
        "hires": [["2025-02", 6]], "hiresRate": [["2025-03", 1.1]],
        "layoffsRate": [["2025-03", 2.4], ["2025-03", 1.0]],
        "quitsRate": [["2025-04", 3]], "otherSeparations": [["2025-03", 2]],
        "separationsRate": [["2025-03", 2.3]],
    },
}
assert set(packet) == {"checked", "series"}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(12000)
        calls, errors = [], []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())

        def reply(route):
            calls.append(route.request)
            assert "authorization" not in route.request.headers
            route.fulfill(json=packet, headers={"Access-Control-Allow-Origin": "*"})

        page.route(endpoint, reply)
        page.goto(url+"#desk")
        page.get_by_role("button", name="MACRO · Economy", exact=True).click()
        panel = page.locator("#release-analysis")
        panel.locator("summary").first.click()
        expect(panel.locator("input[type=file]")).to_be_hidden()
        panel.get_by_text("View published JOLTS", exact=True).click()
        labor = page.locator("#published-labor")
        rows = labor.locator("tbody tr")
        expect(rows).to_have_count(6)
        expect(labor.locator("a")).to_have_count(12)
        assert len(calls) == 1
        month = labor.get_by_label("Published JOLTS month")
        if archived:
            expect(month).to_have_value("2026-10")
            # The original four-level receipt predates the expanded public feed.
            expanded = "separations" in packet["series"]
            levels = ["7,739", "5,365", "Unavailable", "3,300", "1,567", "Unavailable"]
            rates = ["Unavailable"] * 6
            if expanded:
                levels[2], levels[5] = "5,202", "334"
                rates = ["4.6", "3.4", "3.3", "2.1", "1.0", "0.2"]
            expect(labor).to_contain_text("12 of 12 fields" if expanded else "4 of 12 fields")
            for i, (level, rate) in enumerate(zip(levels, rates)):
                cells = rows.nth(i).locator("td")
                expect(cells.nth(1)).to_have_text(level)
                expect(cells.nth(4)).to_have_text(rate)
        else:
            expect(month).to_have_value("2025-03")
            expect(labor).to_contain_text("5 of 12 fields")
            for i, expected in [(1,"0"), (2,"-5"), (4,"0.0"), (5,"—")]:
                expect(rows.first.locator("td").nth(i)).to_have_text(expected)
            expect(rows.nth(1).locator("td").nth(1)).to_have_text("Unavailable")
            expect(rows.nth(4).locator("td").nth(4)).to_have_text("Unavailable")
            month.select_option("2025-02")
            expect(rows.first.locator("td").nth(2)).to_have_text("+1")
        page.get_by_label("Indicator group",exact=True).select_option("Energy")
        expect(labor).to_be_hidden()
        page.get_by_label("Indicator group",exact=True).select_option("Jobs and wages")
        expect(labor).to_be_visible()
        for panel in (labor,):
            expect(panel).to_be_visible()
            assert panel.locator(".tablewrap").evaluate("el => el.scrollWidth <= el.clientWidth"), width
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.route(endpoint, lambda r: r.abort())
        page.locator("#load-series").click()
        expect(page.locator("#official-series")).to_contain_text("Indicator refresh unavailable")
        expect(rows).to_have_count(0)
        assert not errors, errors
        print(width, "published receipt" if archived else "synthetic", "online labor, gaps, privacy and clearing passed")
        page.close()
    browser.close()
