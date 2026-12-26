"""Loopback regression. Use --archive for the unmodified Dec 19 SEC snapshot."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback report")
archive = "--archive" in sys.argv


def synthetic(route, *, damaged=False):
    response = route.fetch()
    data = response.json()

    def set_cash(row, cash, capex):
        values = row.get("metrics", row.get("values"))
        values.update(operating_cash=cash, capex=capex, free_cash_flow=cash-capex)
        # Simulate a signed disclosure with matching stored evidence. In
        # the separate contradiction control only the value was changed.
        if not damaged:
            for key in ("operating_cash", "capex"):
                proof = row["evidence"][key]
                if "value" in proof:
                    proof["value"] = values[key]

    if "rows" in data:
        set_cash(next(row for row in data["rows"] if row["ticker"] == "AAPL"), 22, -6)
    else:
        set_cash(data["history"][0], 22, -6)
        set_cash(data["history"][1], 3, 8)
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route(url + "index-data/*.json", synthetic)
            page.route(url + "index-financials/0000320193.json", synthetic)
        page.goto(url, wait_until="domcontentloaded")
        symbol = "SAH" if archive else "AAPL"
        page.locator("#monitor-search").fill(symbol)
        page.locator("#monitor-body").get_by_role("button", name=symbol, exact=True).click()
        snapshot = page.locator("#terminal-snapshot")
        expect(snapshot).to_contain_text("Annual FCF withheld")
        expect(snapshot.locator("article").filter(has_text="Annual FCF").locator("strong")).to_have_text("Unavailable")
        page.locator("#graphite-functions").get_by_text("Charts").click()
        facts = page.locator("#gp-facts")
        expect(facts.locator(".kv").filter(has_text="Free cash flow").locator("strong")).to_have_text("—")
        rows = page.locator("#gp-history tbody tr")
        expect(rows).to_have_count(5)
        expect(rows.first.locator("td").nth(5)).to_have_text("$-149.9M" if archive else "$-6")
        expect(rows.first.locator("td").last).to_have_text("—")
        if archive:
            expect(rows.locator("td:last-child")).to_have_text(["—"] * 5)
            expect(page.locator("#gp")).not_to_contain_text("717.3M")
            # Read the local archive to distinguish the source receipt from the guarded view.
            history = page.request.get(url + "index-financials/0001043509.json").json()["history"]
            assert history[0]["values"]["free_cash_flow"] == 717300000
            assert history[0]["values"]["capex"] == -149900000
            assert history[0]["evidence"]["capex"]["accession"] == "0001628280-26-010570"
        else:
            expect(rows.nth(1).locator("td").last).to_have_text("$-5")
        page.locator("#terminal-financial-metric").select_option("free_cash_flow", force=True)
        with page.expect_download() as download:
            page.locator("#gp-output").click()
        with open(download.value.path(), encoding="utf-8-sig") as stream:
            points = [(x["label"], float(x["value"])) for x in csv.DictReader(stream)]
        assert points == ([("2020-12-31", 153900000)] if archive else [("2025-09-30", -5)]), points
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if not archive:
            for pattern in ("index-data/*.json", "index-financials/0000320193.json"):
                page.unroute(url + pattern)
                page.route(url + pattern, lambda route: synthetic(route, damaged=True))
            page.goto(url+"#desk", wait_until="domcontentloaded")
            page.reload(wait_until="domcontentloaded")
            page.locator("#monitor-search").fill(symbol)
            page.locator("#monitor-body").get_by_role("button", name=symbol, exact=True).click()
            page.locator("#graphite-functions").get_by_text("Charts").click()
            expect(rows).to_have_count(5)
            # A signed value without the corresponding receipt is not
            # evidence of a negative payment. No sign or FCF may leak.
            expect(rows.first.locator("td").nth(5)).to_have_text("—")
            expect(rows.first.locator("td").last).to_have_text("—")
            expect(rows.nth(1).locator("td").last).to_have_text("—")
            expect(snapshot).not_to_contain_text("Annual FCF withheld")
        assert not errors, errors
        print(width, symbol, "snapshot, fiscal history and GP export passed", flush=True)
        page.close()
    browser.close()
