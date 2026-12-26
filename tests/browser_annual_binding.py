"""Exercise annual evidence and actual Excel downloads. --archive-dec25 uses original published figures."""
from io import BytesIO
import re
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Local review only.")
archive = "--archive-dec25" in sys.argv

# Dollars in millions from the cited annual reports. The small generated
# controls are only for schema, mismatched amount and negative-path tests.
observations = [
    ("MSFT", "0000789019", "2026-06-30", "2026-07-29", "0001193125-26-323660", 331839, 66987),
    ("AAPL", "0000320193", "2026-09-26", "2026-11-03", "0000320193-26-000026", 478834, 136056)
] if archive else [
    ("AAPL", "0000320193", "2026-09-30", "2026-11-01", "0000320193-26-900001", 0.000120, 0.000016)
]


def change(route):
    response = route.fetch()
    packet = response.json()
    year = packet["history"][0]
    year["annual_sources"] = [{
        "fields": ["revenue"], "member_sha256": "a"*64,
        "event": "response_retrieved", "recorded_at_utc": "2026-11-15T01:02:03+00:00",
        "url": "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json",
    }]
    if mismatch:
        year["evidence"]["revenue"]["value"] = 987654321
        year["annual_sources"][0]["url"] += "?private=PRIVATE_SENTINEL"
    route.fulfill(response=response, json=packet)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 320, 390, 1280, 1920, 2560, 3440):
        for mismatch in ([False] if archive else [False, True]):
            page = browser.new_page(viewport={"width": width, "height": 970}, service_workers="block")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
            if not archive:
                page.route(url+"index-financials/0000320193.json", change)
            page.goto(url+"#models", wait_until="domcontentloaded")
            previous = None
            for ticker, cik, end, filed, accession, revenue, cash in observations:
                page.get_by_label("Find company for financial model").fill(ticker)
                model = page.get_by_label("Select company for financial model")
                issuer = model.locator("option").filter(has_text=re.compile("^"+ticker+" · ")).first
                model.select_option(value=issuer.get_attribute("value"))
                panel = page.locator("#annual-receipts")
                expect(panel).to_contain_text("Annual statements", timeout=30000)
                panel.locator("summary").first.click()
                expect(panel.get_by_label("Fiscal year end")).to_have_value(end)
                line = panel.locator("tbody tr").first
                index = "https://www.sec.gov/Archives/edgar/data/"+str(int(cik))+"/"+accession.replace("-", "")+"/"+accession+"-index.htm"
                if mismatch:
                    expect(line.locator("td").nth(1)).to_have_text("—")
                    expect(line.locator("a")).to_have_count(0)
                    expect(line).to_contain_text("Incompatible receipt")
                    expect(panel).not_to_contain_text("PRIVATE_SENTINEL")
                    expect(panel).not_to_contain_text("Response retrieved")
                else:
                    expect(line.locator("a")).to_have_attribute("href", index)
                    expect(line.locator("td").nth(1)).to_have_text(f"{round(revenue*1e6):,}")
                    expect(line.locator("td").nth(2)).to_have_text(filed)
                    expect(line.locator("td").last).to_contain_text(end)
                    if not archive:
                        expect(line).to_contain_text("10-K")
                        expect(line).to_contain_text("2025-10-01")
                        detail = panel.locator("details").filter(has_text="Response retrieved")
                        detail.locator("summary").click()
                        expect(detail).to_contain_text("a"*64)
                expect(panel.locator("tbody tr").filter(has_text="net income").locator("a")).to_have_attribute("href", index)
                if previous:
                    expect(panel).not_to_contain_text(previous)
                panel.locator("summary").first.click()
                page.get_by_role("tab", name="Historical statements", exact=True).click()
                with page.expect_download() as download:
                    page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
                book = load_workbook(BytesIO(download.value.path().read_bytes()), data_only=True)
                sources = list(book["Sources and notes"].values)
                selected = [r for r in sources if r[0] == "revenue" and r[1] == end]
                income = {r[0]: r for r in book["Income statement"].values}
                flows = {r[0]: r for r in book["Cash flow statement"].values}
                assert income["Revenue"][-1] == (None if mismatch else revenue)
                assert flows["Free cash flow (CFO − capex)"][-1] == cash
                assert "PRIVATE_SENTINEL" not in str(sources)
                if mismatch:
                    assert selected == [] and "987654321" not in str(sources)
                else:
                    record, = selected
                    assert record[3:6] == (filed, accession, index)
                    assert record[10] == cik
                    if not archive:
                        assert record[6:10] == ("10-K", "2025-10-01", "USD", "us-gaap")
                        assert record[11:] == ("response_retrieved", "2026-11-15T01:02:03+00:00", "a"*64)
                assert not previous or previous not in str(sources)
                previous = accession
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                print(width, ticker, "archive" if archive else "mismatch" if mismatch else "fixture",
                      "annual statement, Excel dollars in millions and filing evidence passed", flush=True)
            assert not errors, errors
            page.close()
    browser.close()
