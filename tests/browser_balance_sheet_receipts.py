"""Models and XLSX. Use --archive-dec25 for real comparative editions."""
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
cases = [
    ("UHAL", "2022-03-31", 17327.183, 11347.089, 5952.492),
    ("AAPL", "2022-09-24", 352755, 302083, 50672),
] if archive else [("AAPL", "2022-09-30", None, None, None)]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 320, 390, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 980}, service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        page.goto(url+"#models", wait_until="domcontentloaded")
        for ticker, period, assets, liabilities, equity in cases:
            page.get_by_label("Find company for financial model").fill(ticker)
            model = page.get_by_label("Select company for financial model")
            issuer = model.locator("option").filter(has_text=re.compile("^"+ticker+" · ")).first
            model.select_option(value=issuer.get_attribute("value"))
            page.get_by_role("tab", name="Historical statements", exact=True).click()
            table = page.locator("table.val-table").filter(has=page.get_by_text("Balance sheet", exact=True))
            expect(table.locator("th").nth(1)).to_have_text(period)
            check = table.locator("tbody tr").last
            expect(check).to_contain_text("Assets − liabilities − reported equity")
            expect(check.locator("td").nth(1)).to_have_text("—")
            note = page.locator("#valuation-studio .val-note").filter(has_text="Balance check requires one filing")
            expect(note).to_be_visible()
            if archive:
                expect(note).to_contain_text(period)
                expect(check.locator("td").last).to_have_text("0.0")
                expect(table.locator("tbody tr").nth(3).locator("td").nth(1)).to_have_text(f"{assets:,.1f}")
            with page.expect_download() as download:
                page.get_by_role("button", name="Download formatted Excel (.xlsx)", exact=True).click()
            book = load_workbook(BytesIO(download.value.path().read_bytes()), data_only=True)
            sheet = book["Balance sheet"]
            assert sheet["A4"].value == note.inner_text()
            assert sheet["B6"].value == period
            assert [sheet[f"B{i}"].value for i in (10, 14, 15)] == [assets, liabilities, equity]
            assert [sheet[f"{c}17"].value for c in "BCD"] == [None]*3
            if archive:
                assert [sheet[f"{c}17"].value for c in "EF"] == [0, 0]
                refs = [r for r in book["Sources and notes"].values
                        if r[1] == period and r[0] in ("assets", "liabilities", "equity")]
                assert len(refs) == 3 and len({r[4] for r in refs}) == 2
                assert all(r[5].endswith("/"+r[4]+"-index.htm") for r in refs)
                if ticker == "UHAL":
                    assert {r[4] for r in refs} == {"0000950170-24-066736", "0000004457-23-000052"}
            else:
                assert sheet["F17"].value is None
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            print(width, ticker, period, "balance table and workbook agree", flush=True)
        assert not errors, errors
        page.close()
    browser.close()
