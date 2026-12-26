"""Run on a loopback desktop fixture or the 19 December public SEC archive."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/")+"/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback report")
archive = "--archive" in sys.argv


def synthetic(route, *, mismatch=False):
    response = route.fetch()
    data = response.json()
    for row in data["rows"]:
        if row["ticker"] == "AAPL":
            row["metrics"].update(operating_cash=100, capex=-5, free_cash_flow=105)
            for key in ("capex", "operating_cash"):
                proof = row["evidence"][key]
                proof["accession"] = "0000320193-26-000111"
                if not mismatch:
                    proof["value"] = row["metrics"][key]
    route.fulfill(response=response, json=data)


def download(page, button):
    with page.expect_download() as event:
        button.click()
    with open(event.value.path(), encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280,1440,1920,2560,3440):
        page = browser.new_page(viewport={"width":width,"height":960}, service_workers="block")
        page.set_default_timeout(40000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route(url+"index-data/chunk-*.json", synthetic)
        page.goto(url+"#desk", wait_until="domcontentloaded")
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=100000)
        ticker = "SAH" if archive else "AAPL"
        cik = "0001043509" if archive else "0000320193"
        accession = "0001628280-26-010570" if archive else "0000320193-26-000111"
        filed = "2026-02-23" if archive else "2026-11-01"
        index = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{accession}-index.htm"
        page.locator("#monitor-search").fill(ticker)
        page.locator("#monitor-sort").select_option("free_cash_flow")
        cell = page.locator("#monitor-body tr").first.locator("td").nth(4)
        expect(cell).to_have_text("—")
        expect(cell).to_have_attribute("title","Negative PP&E payment · outlay direction unresolved · See SEC coverage")
        monitor = download(page, page.locator("#monitor-export"))
        assert next(r for r in monitor if r["ticker"] == ticker)["free_cash_flow_usd"] == ""
        panel = page.locator("#coverage-desk")
        panel.locator("summary").click()
        expect(panel.get_by_role("status")).to_contain_text("2,680 / 4,471" if archive else "0 / 2")
        state = panel.get_by_label("Coverage state")
        rows = panel.locator("tbody tr")
        if archive:
            expect(rows).to_have_count(10)
            panel.get_by_text("Next gaps",exact=True).click()
            expect(panel).to_contain_text("11–20")
        state.select_option("Signed payment")
        expect(rows).to_have_count(1)
        expect(rows).to_contain_text("Negative PP&E payment")
        expect(rows.locator("a")).to_have_count(2)
        expect(rows.locator("a").last).to_have_attribute("href",index)
        export = panel.get_by_text("Export coverage review",exact=True)
        data = download(page, export)
        assert len(data) == 1
        item = data[0]
        assert item["eligible_usd"] == "" and item["state"] == "Signed payment"
        assert item["input_2_usd"] == ("-149900000" if archive else "-5")
        assert item["input_2_sec_index"] == index and item["cik"] == cik
        assert len(item["snapshot_id"]) == 64
        panel.get_by_label("Find issuer").fill(cik)
        panel.get_by_label("Annual field").select_option("capex")
        state.select_option("all")
        expect(rows).to_contain_text("-149,900,000" if archive else "-5")
        expect(rows.locator("a")).to_have_count(1)
        date = panel.get_by_label("Coverage filed before")
        date.fill(filed)
        expect(rows).to_contain_text("Outside cutoff")
        expect(rows.locator("a")).to_have_count(0)
        record = download(page,export)[0]
        assert record["eligible_usd"] == record["input_1_filed"] == record["input_1_sec_index"] == ""
        date.fill("2027-01-01")
        expect(export).to_be_disabled()
        expect(rows).to_have_count(0)
        date.fill("2026-11-10")
        state.select_option("all")
        expect(rows.locator("a")).to_have_attribute("href",index)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        rows.get_by_role("button",name=ticker,exact=True).click()
        expect(page.locator("#terminal-selected")).to_contain_text(ticker)
        expect(page.locator("#terminal-filing")).to_be_visible()
        if not archive:
            # Do not classify an altered amount as a reported negative.
            chunks = url+"index-data/chunk-*.json"
            page.unroute(chunks)
            page.route(chunks, lambda route: synthetic(route, mismatch=True))
            page.goto(url+"#desk", wait_until="domcontentloaded")
            page.reload(wait_until="domcontentloaded")
            expect(page.locator("#monitor-body button").first).to_be_visible(timeout=90000)
            page.locator("#monitor-search").fill(ticker)
            page.locator("#monitor-sort").select_option("free_cash_flow")
            expect(cell).to_have_text("—")
            reason = cell.get_attribute("title") or ""
            assert "Invalid value" in reason and "Negative PP&E payment" not in reason, reason
            monitor = download(page, page.locator("#monitor-export"))
            assert next(r for r in monitor if r["ticker"] == ticker)["free_cash_flow_usd"] == ""
        assert not errors, errors
        print(width, "archive" if archive else "fixture", "CIK coverage, outlay, citations, cutoff, exports and navigation passed")
        page.close()
    browser.close()
