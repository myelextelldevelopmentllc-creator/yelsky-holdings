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
        "t3m": [["2025-04-15", 3.0], ["2025-04-16", 3.5]],
        "t2y": [["2025-04-15", 2.5]], "t10y": [["2025-04-15", 2.0], ["2025-04-16", 3.5]],
        "t30y": [["2025-04-15", 2.1]], "fedFunds": [["2025-04-18", 9]],
        "brent": [["2025-04-15", -1], ["2025-04-16", 0]], "wti": [["2025-04-15", -2]],
        "gas": [["2025-02-30", 4.03]],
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
        area = page.locator("#official-series")
        rates = area.locator("#published-rates")
        energy = area.locator("#published-energy")
        rates.locator("summary").click()
        energy.locator("summary").click()
        yields = rates.locator("tbody tr")
        crude = energy.locator("tbody tr")
        if archived:
            expect(yields.first.locator("td")).to_have_text(
                ["2026-12-17", "4.40", "4.81", "4.99", "5.38", "4.14", "+18", "+59", "+39"])
            expect(crude.first.locator("td")).to_have_text(["2026-12-15", "77.73", "83.33", "3.29", "+5.60"])
        else:
            expect(yields.first.locator("td")).to_have_text(
                ["2025-04-16", "3.50", "—", "3.50", "—", "—", "—", "0", "—"])
            expect(yields.last.locator("td")).to_have_text(
                ["2025-04-15", "3.00", "2.50", "2.00", "2.10", "—", "-50", "-100", "+10"])
            expect(crude.first.locator("td")).to_have_text(["2025-04-16", "—", "0.00", "—", "—"])
            expect(crude.last.locator("td")).to_have_text(["2025-04-15", "-2.00", "-1.00", "—", "+1.00"])
            expect(area.locator("[data-series=fedFunds],[data-series=gas]")).to_have_count(0)
        for panel in (rates, energy):
            expect(panel).to_be_visible()
            assert panel.locator(".tablewrap").evaluate("el => el.scrollWidth <= el.clientWidth"), width
        select = area.get_by_label("Indicator group", exact=True)
        select.select_option(label="Rates and money")
        expect(energy).to_be_hidden()
        expect(rates).to_be_visible()
        select.select_option(label="Energy")
        expect(energy).to_be_visible()
        expect(rates).to_be_hidden()
        assert len(calls) == 1
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.route(endpoint, lambda r: r.fulfill(json={"checked": packet["checked"], "series": {
            "t3m": [["2025-03-14", 3], ["2025-03-14", 4]], "gas": [["2025-03-21", None]]}},
            headers={"Access-Control-Allow-Origin": "*"}))
        page.locator("#load-series").click()
        expect(yields).to_have_count(0)
        expect(crude).to_have_count(0)
        expect(area.locator("[data-series=t3m],[data-series=gas]")).to_have_count(0)
        assert not errors, errors
        print(width, "receipt" if archived else "fixture", "spreads, gaps, filtering and refresh passed", flush=True)
        page.close()
    browser.close()
