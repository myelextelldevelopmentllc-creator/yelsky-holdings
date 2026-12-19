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


def synthetic(route):
    response = route.fetch()
    data = response.json()
    if "rows" in data:
        values = next(row for row in data["rows"] if row["ticker"] == "AAPL")["metrics"]
    else:
        values = data["history"][0]["values"]
        data["history"][1]["values"].update(operating_cash=3, capex=8, free_cash_flow=-5)
    values.update(operating_cash=22, capex=-6, free_cash_flow=28)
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
        assert not errors, errors
        print(width, symbol, "snapshot, fiscal history and GP export passed", flush=True)
        page.close()
    browser.close()
