"""Compare the actual trend, statements, and downloaded workbook after late loading."""
from io import BytesIO
import re
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
assert urlsplit(url).hostname == "127.0.0.1"
archive = "--archive-dec25" in sys.argv


def conflicting(route):
    response = route.fetch()
    packet = response.json()
    target = packet["history"][1]["evidence"]["capex"]
    target["accession"] = "0000320193-25-990002"
    route.fulfill(response=response, json=packet)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390, 320, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 980}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not archive:
            page.route(url+"index-financials/0000320193.json", conflicting)
        page.goto(url+"#models", wait_until="domcontentloaded")
        search = page.get_by_label("Find company for financial model")
        expect(search).to_be_visible(timeout=60000)

        def select(ticker):
            page.get_by_label("Find company for financial model").fill(ticker)
            model = page.get_by_label("Select company for financial model")
            option = model.locator("option").filter(has_text=re.compile("^"+ticker+" · ")).first
            model.select_option(value=option.get_attribute("value"))
            panel = page.locator("#financial-model-panel")
            panel.locator(".trend-controls").get_by_text("Free cash flow").click()
            return panel

        key, end = ("ABAT", "2023-06-30") if archive else ("AAPL", "2025-09-30")
        panel = select(key)
        expect(panel).to_contain_text("Free cash flow withheld for " + end)
        expect(panel.locator(".financial-trend circle")).to_have_count(0)
        page.get_by_role("tab", name="Historical statements", exact=True).click()
        cash = panel.locator("table").filter(has_text="Cash flow statement").first
        expect(cash).to_be_visible()
        index = cash.locator("th").all_text_contents().index(end)
        expect(cash.locator("tr").filter(has_text="Free cash flow").locator("td").nth(index)).to_have_text("—")
        with page.expect_download(timeout=30000) as download:
            page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
        book = load_workbook(BytesIO(download.value.path().read_bytes()), data_only=True)
        rows = {r[0]: r for r in book["Cash flow statement"].values}
        assert rows["USD in millions"][index] == end
        assert rows["Free cash flow (CFO − capex)"][index] is None
        assert rows["Capital expenditure (cash outlay)"][index] is not None
        if archive:
            msft = select("MSFT")
            expect(msft).not_to_contain_text("Free cash flow withheld for")
            points = msft.locator(".financial-trend circle")
            expect(points).to_have_count(5)
            expect(points.last).to_have_attribute("aria-label", re.compile("2026-06-30: .*67[.]0B"))
            select(key)
            expect(panel.locator(".financial-trend circle")).to_have_count(0)
        assert not errors, errors
        print(width, key, "FCF trend, statements and workbook agree", flush=True)
        page.close()
    browser.close()
