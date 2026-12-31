"""Swap unedited annual responses under the wrong URL. --archive-dec25 uses real legacy data."""
from io import BytesIO
import re
import shutil
import sys
from urllib.parse import urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run on loopback only.")
archive = "--archive-dec25" in sys.argv
companies = {
    "MSFT": ("0000789019", "2026-06-30", 331839),
    "AAPL": ("0000320193", "2026-09-26" if archive else "2026-09-30", 478834 if archive else 0.000120),
}


def substitute(route):
    name = route.request.url
    if not wrong:
        route.continue_()
        return
    target = name.removeprefix(url+"index-financials/").removesuffix(".json")
    other = next(cik for cik, _, _ in companies.values() if cik != target)
    reply = route.fetch(url=url+"index-financials/"+other+".json", max_redirects=0)
    assert reply.ok
    exchanged.append((target, other))
    route.fulfill(response=reply)


def choose(ticker):
    page.get_by_label("Find company for financial model").fill(ticker)
    model = page.get_by_label("Select company for financial model")
    issuer = model.locator("option").filter(has_text=re.compile("^"+ticker+" · ")).first
    model.select_option(value=issuer.get_attribute("value"))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 320, 390, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 980}, service_workers="block")
        if archive:
            # The full issuer archive can take longer than the small local fixture to hydrate.
            page.set_default_timeout(120_000)
        exchanged, errors, wrong = [], [], True
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        for cik, _, _ in companies.values():
            page.route(url+"index-financials/"+cik+".json", substitute)
        page.goto(url+"#models", wait_until="domcontentloaded")
        try_names = ["MSFT", "AAPL"] if archive else ["AAPL"]
        studio = page.locator("#valuation-studio")
        for name in try_names:
            cik, end, amount = companies[name]
            choose(name)
            warnings = ("Historical detail could not be loaded", "Embedded summary only", "DCF withheld")
            for warning in warnings:
                expect(studio).to_contain_text(warning, timeout=120_000 if archive else 30_000)
            assert any(cik == a and a != b for a, b in exchanged)
            page.get_by_role("tab", name="Historical statements", exact=True).click()
            income = page.locator("table.val-table").filter(has=page.get_by_text("Income statement", exact=True))
            expect(income.locator("th")).to_have_count(2)
            expect(income.locator("th").last).to_have_text(end)
            with page.expect_download() as download:
                page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
            book = load_workbook(BytesIO(download.value.path().read_bytes()), data_only=True)
            for warning in warnings:
                for sheet in ("Income statement", "Balance sheet", "Cash flow statement"):
                    assert warning in book[sheet]["A4"].value
                assert any(r[0] == "Coverage" and warning in r[1] for r in book["Sources and notes"].values)
            assert not {"DCF forecast", "Sensitivity", "Valuation bridge", "Time-period projections"} & set(book.sheetnames)
            assert book["Income statement"]["B7"].value == amount
            source = [row for row in book["Sources and notes"].values if row[0] == "revenue"]
            assert len(source) == 1 and source[0][1] == end
            assert source[0][5].startswith(f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/")
        wrong = False
        if not archive:
            choose("MSFT")
        choose(try_names[0])
        page.get_by_role("tab", name="Historical statements", exact=True).click()
        expect(studio).not_to_contain_text("Historical detail could not be loaded")
        expect(studio).not_to_contain_text("Embedded summary only")
        if archive:
            # Only these revenue observations share the summary's verified receipt.
            # Do not treat a recovery as permission to display the older filings.
            dates = ["2024-06-30", "2025-06-30", "2026-06-30"]
            warnings = ("Legacy detail omitted", "3 entire periods", "DCF withheld")
            for warning in warnings:
                expect(studio).to_contain_text(warning)
            expect(income.locator("th")).to_have_text(["USD in millions", *dates])
            with page.expect_download() as download:
                page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
            recovered = load_workbook(BytesIO(download.value.path().read_bytes()), data_only=True)
            for sheet in ("Income statement", "Balance sheet", "Cash flow statement"):
                assert all(warning in recovered[sheet]["A4"].value for warning in warnings)
            assert not {"DCF forecast", "Sensitivity", "Valuation bridge", "Time-period projections"} & set(recovered.sheetnames)
            income_rows = list(recovered["Income statement"].values)
            assert list(income_rows[5][1:4]) == dates
            assert list(income_rows[6][1:4]) == [245122, 281724, 331839]
            receipts = [r for r in recovered["Sources and notes"].values if r[0] == "revenue"]
            accession = "0001193125-26-323660"
            index = f"https://www.sec.gov/Archives/edgar/data/789019/{accession.replace('-', '')}/{accession}-index.htm"
            assert [r[1] for r in receipts] == dates
            assert all(r[3:6] == ("2026-07-29", accession, index) for r in receipts)
        else:
            expect(income.locator("th")).to_have_count(6)
        expect(income.locator("th").last).to_have_text(companies[try_names[0]][1])
        assert not errors, errors
        print(width, try_names, "wrong responses rejected, summary preserved, good history recovered", flush=True)
        page.close()
    browser.close()
