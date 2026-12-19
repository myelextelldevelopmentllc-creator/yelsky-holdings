"""Issuer comparisons on loopback. --archive uses the unmodified saved SEC data."""
from pathlib import Path
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.metrics import TAGS

source = (Path(__file__).resolve().parents[1] / "research/terminal.js").read_text()
assert json.loads(source.split("const issuerAccountTags=", 1)[1].split(";", 1)[0]) == {
    key: list(tags) for key, tags in TAGS.items()
}

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against a loopback report.")
real = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not real:
            def fixture(route):
                response = route.fetch()
                data = response.json()
                for year in data["history"]:
                    for r in year["evidence"].values():
                        r["accession"] = "0000320193-26-000001"
                route.fulfill(response=response, json=data)
            page.route(url+"index-financials/*.json", fixture)
        page.goto(url, wait_until="domcontentloaded")
        search = page.locator("#monitor-search")
        search.fill("MSFT" if real else "AAPL")
        page.locator("#monitor-body button").first.click()
        box = page.locator("#issuer-accounts")
        box.locator("summary").first.click()
        expect(box.locator('input[type="file"]')).to_have_count(0)
        expect(box).to_contain_text("6 eligible fiscal ends")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        first = box.locator("tbody tr").first
        expect(first.locator("td").nth(1)).to_have_text("331,839,000,000" if real else "120")
        first.locator("summary").first.click()
        expect(first).to_contain_text("RevenueFromContractWithCustomerExcludingAssessedTax" if real else "Revenues")
        if real:
            expect(first.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm")
        field = box.get_by_label("Compare issuer")
        field.fill("0000320193" if real else "MSFT")
        field.press("Enter")
        expect(box).to_contain_text("AAPL · 0000320193" if real else "MSFT · 0000789019")
        expect(first.locator("td").nth(2)).to_have_text("478,834,000,000" if real else "—")
        expect(first.locator("td").last).to_have_text("Same tag" if real else "Missing")
        field.fill("no-result")
        field.press("Enter")
        expect(box).to_contain_text("No published issuer matched")
        expect(first.locator("td")).to_have_count(3)
        box.get_by_text("Clear peer", exact=True).click()
        mode = box.get_by_label("Statement")
        for option, label in (("Balance", "assets"), ("Cash", "operating cash"), ("Ratios", "ROA")):
            mode.select_option(option)
            expect(box).to_contain_text(label)
        expect(first.locator("td").nth(1)).to_have_text("66,987,000,000" if real else "16")
        if real:
            field.fill("SAH")
            field.press("Enter")
            expect(box).to_contain_text("SAH · 0001043509")
            expect(first.locator("td").nth(2)).to_have_text("—")
            expect(box).to_contain_text("Free cash flow requires a nonnegative PP&E payment")
            mode.select_option("Cash")
            capex = box.locator("tbody tr").filter(has_text="capex")
            expect(capex.locator("td").nth(2)).to_have_text("-149,900,000")
            capex.locator("summary").last.click()
            expect(capex.locator("details").last.locator("a").first).to_have_attribute(
                "href", "https://www.sec.gov/Archives/edgar/data/1043509/000162828026010570/0001628280-26-010570-index.htm")
            box.get_by_text("Clear peer", exact=True).click()
        mode.select_option("TTM and EPS")
        if real:
            expect(box).to_contain_text("59,957,000,000")
            expect(box).to_contain_text("20,000,000")
            box.get_by_text("Cash flow inputs · SEC filings").click()
            expect(box.locator("a")).to_have_count(7)
            box.get_by_label("Filings before").fill("2026-10-28")
            expect(box).not_to_contain_text("59,957,000,000")
            expect(box.locator("a")).to_have_count(0)
        mode.select_option("Income")
        before = box.get_by_label("Filings before")
        before.fill("2000-01-01")
        expect(box).to_contain_text("0 eligible fiscal ends")
        expect(box.locator("table")).to_have_count(0)
        before.fill("2099-12-31")
        expect(box).to_contain_text("no later than")
        expect(box.locator("table")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#graphite-functions").get_by_text("Monitor").click()
        search.fill("AAPL" if real else "MSFT")
        page.locator("#monitor-body button").first.click()
        expect(box.locator("a")).to_have_count(0)
        expect(field).to_have_value("")
        assert not errors, errors
        print(width, "archive" if real else "fixture", "annual, peer, cutoffs, sources and reset passed", flush=True)
        page.close()
    browser.close()
