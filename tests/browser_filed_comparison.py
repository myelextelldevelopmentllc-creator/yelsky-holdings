"""Desktop integration check against the local synthetic SEC report."""
import csv
from pathlib import Path
from openpyxl import load_workbook
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
real = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#models")
        if not real:
            def fixture(route):
                response=route.fetch()
                data=response.json()
                for year in data["history"]:
                    for receipt in year["evidence"].values():
                        receipt["accession"]="0000320193-26-000001"
                route.fulfill(response=response,json=data)
            page.route("**/index-financials/*.json",fixture)
        ticker="MSFT" if real else "AAPL"
        search=page.get_by_role("searchbox",name="Find company for financial model")
        expect(search).to_be_visible(timeout=60000)
        search.fill(ticker)
        page.get_by_role("button",name="Open model",exact=True).click()
        annual=page.locator("#annual-receipts")
        annual.locator("summary").first.click(timeout=20000)
        annual.get_by_label("Compare prior year").check()
        line=annual.locator("tbody tr").first
        expect(line.locator("td").nth(3)).to_have_text("+50,115,000,000" if real else "+20")
        expect(line.locator("td").nth(4)).to_have_text("+17.79" if real else "+20")
        line.locator("summary").click()
        links=line.locator("a")
        expect(links).to_have_count(2)
        if real:
            expect(links.first).to_have_attribute("href",
                "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm")
            expect(links.last).to_have_text("Filed 2026-07-29 ↗")
        with page.expect_download() as csv_download:
            annual.get_by_text("Comparison CSV").click()
        with Path(csv_download.value.path()).open(newline="") as stream:
            exported=list(csv.reader(stream))
        assert exported[1][0]==("0000789019" if real else "0000320193")
        assert exported[1][6]==("50115000000" if real else "20")
        assert any(r and r[-1].startswith("https://www.sec.gov/Archives/") for r in exported)
        with page.expect_download() as excel_download:
            annual.get_by_text("Comparison XLSX").click()
        with Path(excel_download.value.path()).open("rb") as stream:
            workbook=load_workbook(stream)
        assert workbook.sheetnames==["Annual comparison","SEC receipts"]
        assert workbook.worksheets[0]["G7"].value==int(exported[1][6])
        assert workbook.worksheets[1]["J7"].value==links.first.get_attribute("href")
        assert all(c.data_type!="f" for sheet in workbook for r in sheet for c in r)
        workbook.close()
        for section,count in [("Balance",10),("Cash",5),("Ratios",7)]:
            annual.get_by_label("Statement view").select_option(section)
            expect(annual.locator("tbody tr")).to_have_count(count)
        if real:
            expect(annual.locator("tbody tr").nth(2)).to_contain_text(" pp")
        annual.get_by_label("Fiscal year end").select_option(index=5)
        expect(annual).to_contain_text("No adjacent annual period")
        expect(annual.locator("tbody")).to_have_count(0)
        debt=page.locator("#debt-directory")
        debt.locator("summary").first.click()
        expect(debt.locator("input[type=file]")).to_be_hidden()
        lookup=debt.get_by_label("SEC debt ticker or CIK")
        expect(lookup).to_have_value(ticker)
        if real:
            expect(debt).to_contain_text("40,294,000,000")
            expect(debt.locator("tbody a")).to_have_count(3)
            lookup.fill("789019")
            expect(debt.locator("tbody")).to_have_count(0)
            lookup.press("Enter")
            expect(debt).to_contain_text("40,294,000,000")
        else:
            expect(debt.locator("tbody a")).to_have_count(0)
        lookup.fill("ZZZZNOTLISTED")
        lookup.press("Enter")
        expect(debt).to_contain_text("No issuer found")
        expect(debt.locator("a")).to_have_count(0)
        debt.get_by_text("Optional private instruments and auction results").click()
        expect(debt.locator("input[type=file]")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "SEC archive" if real else "fixture", "comparison, filings, debt search and clearing passed",flush=True)
        page.close()
    browser.close()
