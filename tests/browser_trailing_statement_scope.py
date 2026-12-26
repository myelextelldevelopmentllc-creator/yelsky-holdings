"""Run against the December 25 SEC archive with the current UI on loopback."""
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

ANNUAL = "https://www.sec.gov/Archives/edgar/data/1785424/000162828026016661/kplt-20251231.htm"
INTERIM = "https://www.sec.gov/Archives/edgar/data/1785424/000178542426000009/kplt-20260930.htm"
NOTE = "CCFI was the accounting acquirer"
PAYMENT = "Trailing PP&E payments and free cash flow withheld"
PENSION = "https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm"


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
        if ticker == "TRLV":
            assert summary["A9"].value == "Trailing operating cash"
            assert summary["C9"].value == 242.484
            proof = book["Change of payment scope"]
            assert PAYMENT in proof["A10"].value
            assert proof["D9"].value.endswith("/000175419526000089/tcnnf-20260930.htm")
            assert proof["D7"].value.endswith("/000175419525000067/tcnnf-20250930.htm")
            assert proof["D8"].value.endswith("/000175419526000019/tcnnf-20251231.htm")
        if ticker == "KPLT":
            proof = book["Change of accounting acquirer"]
            assert proof["D7"].value == ANNUAL and proof["D8"].value == INTERIM
            assert NOTE in proof["A9"].value
            columns = {row[0]: row[3] for row in book.worksheets[-1].values if len(row) >= 4}
            assert columns["Operating cash flow"] == 496.767
            assert columns["Capital expenditures"] == 21.414
        book.close()


def pension_comparison(page, original):
    panel = page.locator("#annual-receipts")
    panel.locator("summary").first.click()
    panel.get_by_label("Fiscal year end").select_option("2021-12-31")
    panel.get_by_label("Compare prior year").check()
    panel.get_by_label("Filter comparison lines").fill("net income")
    cells = panel.locator("tbody tr").first.locator("td")
    expect(cells.nth(1)).to_have_text("5,921,000,000")
    expect(cells.nth(2)).to_have_text("5,384,000,000" if original else "5,449,000,000")
    expect(cells.nth(3)).to_have_text("—" if original else "+472,000,000")
    expect(panel.locator(f'a[href="{PENSION}"]')).to_have_count(1 if original else 0)
    with page.expect_download() as event:
        panel.get_by_role("button", name="Comparison XLSX").click()
    with event.value.path().open("rb") as data:
        book = load_workbook(data, read_only=True, data_only=True)
        sheet = book.worksheets[0]
        if original:
            assert sheet["G7"].value is None and sheet["I7"].value is None
            assert sheet["M6"].value == "Pension accounting" and sheet["M7"].value == PENSION
        else:
            assert sheet["G7"].value == 472000000
            assert abs(sheet["I7"].value - 8.662139842172875) < 1e-10
        book.close()


def exercise(page, original=False):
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
    pension_comparison(page, original)

    select("TRLV")
    view.select_option("TTM")
    expect(panel).to_contain_text(PAYMENT)
    expect(panel).to_contain_text("242,484,000 USD")
    expect(panel).to_contain_text("53,408")
    expect(panel).not_to_contain_text("188,182,000")
    view.select_option("Flows")
    expect(panel).to_contain_text(PAYMENT)
    expect(panel).not_to_contain_text("54,302,000")
    workbook(page, "TRLV", 228.628, None)

    select("NBIX")
    view.select_option("TTM")
    expect(panel).not_to_contain_text(PAYMENT)
    expect(panel).to_contain_text("1,039,700,000")
    workbook(page, "NBIX", 748.7, 1039.7)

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
    accounts.get_by_role("button", name="Clear peer").click()
    peer.fill("TRLV")
    peer.press("Enter")
    expect(accounts).to_contain_text(PAYMENT)
    expect(accounts).to_contain_text("242,484,000 USD")
    before.fill("2026-11-05")
    expect(accounts).not_to_contain_text(PAYMENT)
    expect(accounts).not_to_contain_text("242,484,000")
    before.fill("2026-11-06")
    expect(accounts).to_contain_text(PAYMENT)
    expect(accounts).not_to_contain_text(NOTE)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")


def check(browser, origin, width):
    if urlsplit(origin).hostname != "127.0.0.1" or not origin.endswith("/"):
        raise ValueError("Supply the loopback SEC publication URL")
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    # The actual legacy archive has the revised 2020 amount. At two widths
    # compare a controlled replay of the earlier 10-K, leaving disk untouched.
    original = width in (320, 1440)
    reads = []

    def earlier(route):
        response = route.fetch(max_redirects=0)
        packet = response.json()
        period = next(h for h in packet["history"] if h["period_end"] == "2020-12-31")
        assert period["values"]["net_income"] == 5449000000
        period["values"]["net_income"] = 5384000000
        period["evidence"]["net_income"] = {
            "tag": "NetIncomeLoss", "filed": "2021-02-04", "accession": "0001558370-21-000737"
        }
        reads.append(True)
        route.fulfill(response=response, json=packet)

    if original:
        page.route(origin + "index-financials/0000066740.json", earlier)
    try:
        page.goto(origin + "#models", wait_until="domcontentloaded")
        page.wait_for_function("window.yelskyReportReady === true", timeout=60000)
        exercise(page, original)
        assert bool(reads) == original
        assert not errors, errors
        print(width, "KPLT, MSFT, MMM, AMRC, TRLV, NBIX, pension, seven Excel exports passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (320, 390, 1280, 1440, 1920, 2560, 3440):
            check(browser, sys.argv[1], width)
        browser.close()
