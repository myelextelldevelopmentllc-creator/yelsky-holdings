"""Run against the December 25 SEC archive with the current UI on loopback."""
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

ANNUAL = "https://www.sec.gov/Archives/edgar/data/1785424/000162828026016661/kplt-20251231.htm"
INTERIM = "https://www.sec.gov/Archives/edgar/data/1785424/000178542426000009/kplt-20260930.htm"
NOTE = "CCFI was the accounting acquirer"


def sources(panel):
    expect(panel).to_contain_text(NOTE)
    expect(panel).not_to_contain_text("14,179,000")
    expect(panel.locator(f'a[href="{ANNUAL}"]')).to_contain_text("2026-03-11")
    expect(panel.locator(f'a[href="{INTERIM}"]')).to_contain_text("2026-11-13")


def workbook(page, ticker, annual, trailing):
    page.get_by_role("tab", name="10-Q & assumptions", exact=True).click()
    with page.expect_download() as event:
        page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
    download = event.value
    assert download.suggested_filename == f"{ticker}-financial-model.xlsx"
    with download.path().open("rb") as data:
        book = load_workbook(data, read_only=True, data_only=True)
        summary = book.worksheets[0]
        assert summary["C7"].value == annual and summary["C8"].value == trailing
        if ticker == "AMRC":
            assert summary["B8"].value == "2025-09-30"
            assert summary["C9"].value == 33.106 and summary["C10"].value == 96.169
        if ticker == "KPLT":
            proof = book["Change of accounting acquirer"]
            assert proof["D7"].value == ANNUAL and proof["D8"].value == INTERIM
            assert NOTE in proof["A9"].value
            columns = {row[0]: row[3] for row in book.worksheets[-1].values if len(row) >= 4}
            assert columns["Operating cash flow"] == 496.767
            assert columns["Capital expenditures"] == 21.414
        book.close()


def exercise(page):
    panel = page.locator("#period-bridge")
    view = panel.get_by_label("Period comparison")
    search = page.get_by_role("searchbox", name="Find company for financial model")

    def select(symbol):
        search.fill(symbol)
        page.get_by_role("button", name="Open model", exact=True).click()
        expect(panel).to_contain_text("Quarter, fiscal year and trailing cash flow")
        panel.locator("summary").first.click()
        expect(panel).to_contain_text(symbol + " · USD")

    select("KPLT")
    view.select_option("Cash")
    sources(panel)
    for value in ("-11,933,000", "34,000", "496,767,000", "21,414,000"):
        expect(panel).to_contain_text(value)
    for mode in ("TTM", "Flows"):
        view.select_option(mode)
        sources(panel)
        expect(panel.locator("table")).to_have_count(0)
    workbook(page, "KPLT", -11.967, None)
    for ticker, amounts in [("MSFT", (195878, 135921, 59957)), ("MMM", (3629, 952, 2677))]:
        select(ticker)
        view.select_option("TTM")
        expect(panel).not_to_contain_text(NOTE)
        for value in amounts:
            expect(panel).to_contain_text(f"{value * 1000000:,}")
        workbook(page, ticker, 66987 if ticker == "MSFT" else 1396, amounts[-1])

    select("AMRC")
    view.select_option("TTM")
    expect(panel).to_contain_text("Interim 2026-09-30")
    expect(panel).to_contain_text("No reconciled trailing cash flow for this interim period")
    workbook(page, "AMRC", 113.307, 50.244)

    page.keyboard.press("Control+k")
    query = page.locator("#terminal-command-query")
    query.fill("KPLT FA")
    query.press("Enter")
    accounts = page.locator("#issuer-accounts")
    accounts.locator("summary").first.click()
    accounts.get_by_label("Statement", exact=True).select_option("TTM and EPS")
    sources(accounts)
    before = accounts.get_by_label("Filings before")
    before.fill("2026-11-13")
    expect(accounts).not_to_contain_text(NOTE)
    expect(accounts.locator("a")).to_have_count(0)
    before.fill("2026-11-14")
    sources(accounts)
    peer = accounts.get_by_label("Compare issuer")
    peer.fill("MSFT")
    peer.press("Enter")
    expect(accounts).to_contain_text("59,957,000,000")
    sources(accounts)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Supply the loopback SEC publication URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    try:
        page.goto(origin + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        exercise(page)
        assert not errors, errors
        print(width, "KPLT basis, sources, cutoff, MSFT, MMM, AMRC, four Excel exports passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, sys.argv[1], width)
        browser.close()
