"""Desktop integration check against the local synthetic SEC report."""
import csv
from pathlib import Path
from openpyxl import load_workbook
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_filed_comparison(browser, url, real=False):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the local Graphite fixture")
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        if not real:
            cross_issuer=True
            def fixture(route):
                response=route.fetch()
                data=response.json()
                for year in data["history"]:
                    # Supply matching synthetic balance and cash-flow receipts.
                    year["values"]["net_income"]=22 if year["period_end"]=="2026-09-30" else 11
                    year["evidence"]["net_income"]=dict(year["evidence"]["revenue"],tag="NetIncomeLoss")
                    year["period_starts"]["net_income"]=year["period_starts"]["revenue"]
                    for key, value, tag in [("assets",200,"Assets"),("equity",110,"StockholdersEquity"),
                                            ("operating_cash",30,"NetCashProvidedByUsedInOperatingActivities")]:
                        year["values"][key]=value
                        year["evidence"][key]=dict(year["evidence"]["revenue"],tag=tag)
                        if key in ("assets", "equity"):
                            year["evidence"][key].pop("start",None)
                            year["period_starts"].pop(key,None)
                        else:
                            year["period_starts"][key]=year["period_starts"]["revenue"]
                    for key in ("net_income","operating_cash","assets","equity"):
                        year["evidence"][key]["value"]=year["values"][key]
                    # A foreign CIK invalidates the packet. In a matching packet,
                    # a wrong unit must still be excluded from every output.
                    year["values"]["interest_expense"]=987654321
                    year["evidence"]["interest_expense"]=dict(year["evidence"]["revenue"],
                        cik="789019" if cross_issuer else "0000320193",
                        unit="USD" if cross_issuer else "EUR", tag="InterestExpense",value=987654321,
                        accession="0001193125-"+year["period_end"][2:4]+"-000099")
                    year["period_starts"]["interest_expense"]=year["period_starts"]["revenue"]
                route.fulfill(response=response,json=data)
            page.route("**/index-financials/*.json",fixture)
        page.goto(url+"#models")
        ticker="MSFT" if real else "AAPL"
        search=page.get_by_role("searchbox",name="Find company for financial model")
        expect(search).to_be_visible(timeout=60000)
        search.fill(ticker)
        page.get_by_role("button",name="Open model",exact=True).click()
        annual=page.locator("#annual-receipts")
        if not real:
            studio=page.locator("#valuation-studio")
            expect(studio).to_contain_text("Historical detail could not be loaded")
            expect(studio).not_to_contain_text("987,654,321")
            expect(studio.locator('a[href*="0001193125-26-000099"]')).to_have_count(0)
            expect(annual.locator("tbody")).to_have_count(0)
            expect(annual.get_by_text("Comparison CSV")).to_have_count(0)
            cross_issuer=False
            page.reload()
            search.fill(ticker)
            page.get_by_role("button",name="Open model",exact=True).click()
        annual.locator("summary").first.click(timeout=20000)
        annual.get_by_label("Compare prior year").check()
        line=annual.locator("tbody tr").first
        expect(line.locator("td").nth(3)).to_have_text("+50,115,000,000" if real else "+20")
        expect(line.locator("td").nth(4)).to_have_text("+17.79" if real else "+20")
        line.locator("summary").click()
        links=line.locator("a")
        expect(links).to_have_count(2)
        if not real:
            conflict=annual.locator("tbody tr").filter(has_text="interest expense")
            expect(conflict).to_have_count(1)
            expect(conflict.locator("summary")).to_have_text("Incompatible receipt")
            expect(conflict.locator("a")).to_have_count(0)
            expect(conflict).not_to_contain_text("987,654,321")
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
        if not real:
            blocked=next(r for r in exported if len(r)>2 and r[2]=="interest expense")
            assert blocked[4:7]==["","",""] and blocked[9]=="Incompatible receipt"
            assert "987654321" not in str(exported) and "0001193125-26-000099" not in str(exported)
        with page.expect_download() as excel_download:
            annual.get_by_text("Comparison XLSX").click()
        with Path(excel_download.value.path()).open("rb") as stream:
            workbook=load_workbook(stream)
        assert workbook.sheetnames==["Annual comparison","SEC receipts"]
        assert workbook.worksheets[0]["G7"].value==int(exported[1][6])
        assert workbook.worksheets[1]["J7"].value==links.first.get_attribute("href")
        assert all(c.data_type!="f" for sheet in workbook for r in sheet for c in r)
        if not real:
            values=[c.value for sheet in workbook for r in sheet for c in r]
            assert "Incompatible receipt" in values and 987654321 not in values
            assert "0001193125-26-000099" not in str(values)
        workbook.close()
        for section,count in [("Balance",10),("Cash",5),("Ratios",7)]:
            annual.get_by_label("Statement view").select_option(section)
            expect(annual.locator("tbody tr")).to_have_count(count)
        roe=annual.locator("tbody tr").nth(2)
        expect(roe.locator("td").first).to_have_text("ROE (%)")
        if real:
            # The Dec 19 MSFT packet has different filing versions for the
            # FY24 opening pair. Do not display a change against that base.
            expect(roe.locator("td").nth(1)).to_have_text("34.04")
            expect(roe.locator("td").nth(2)).to_have_text("—")
            expect(roe.locator("td").nth(3)).to_have_text("—")
            expect(roe.locator("summary")).to_have_text("Missing input")
        else:
            # 22/110 minus 11/110 equals 10 percentage points.
            expect(roe.locator("td").nth(3)).to_have_text("+10 pp")
        annual.get_by_label("Statement view").select_option("Mix")
        expect(annual.get_by_label("Compare prior year")).to_be_hidden()
        annual.get_by_role("button", name="equity", exact=True).click()
        detail=annual.locator("table").first.locator("tbody tr").first
        if not real:
            expect(detail.locator("td").nth(5)).to_have_text("55%")
            expect(detail.locator("a")).to_have_count(2)
            annual.get_by_role("button", name="operating cash", exact=True).click()
            expect(detail.locator("td").nth(5)).to_have_text("25%")
        with page.expect_download() as mix_download:
            annual.get_by_role("button", name="Common-size CSV").click()
        with Path(mix_download.value.path()).open(newline="") as stream:
            mix=list(csv.reader(stream))
        assert len(mix)==151
        assert mix[1][0]==exported[1][0]
        assert mix[1][12]==mix[1][16] and mix[1][12].startswith("https://www.sec.gov/Archives/")
        if not real:
            invalid=[r for r in mix[1:] if r[3]=="interest_expense"]
            assert len(invalid)==6 and all(r[8]=="Incompatible receipt" and r[9:13]==[""]*4 for r in invalid)
            print(width, "Foreign packet rejected and incompatible unit excluded from comparison, CSV, workbook and common-size export",flush=True)
        annual.get_by_label("Fiscal year end").select_option(index=5)
        expect(annual.locator("table").first.locator("tbody tr")).to_have_count(1)
        annual.get_by_label("Statement view").select_option("Income")
        expect(annual).to_contain_text("No adjacent annual period")
        expect(annual.locator("tbody")).to_have_count(0)
        debt=page.locator("#debt-directory")
        debt.locator("summary").first.click()
        expect(debt.locator("input[type=file]")).to_be_hidden()
        lookup=debt.get_by_label("SEC debt ticker or CIK")
        expect(lookup).to_have_value(ticker)
        balances=debt.locator("#filed-debt + p + div")
        expect(balances).to_have_count(1)
        if real:
            expect(balances).to_contain_text("40,294,000,000")
            expect(balances.locator("tbody a")).to_have_count(3)
            lookup.fill("789019")
            expect(balances.locator("tbody")).to_have_count(0)
            lookup.press("Enter")
            expect(balances).to_contain_text("40,294,000,000")
        else:
            expect(balances.locator("tbody a")).to_have_count(0)
        lookup.fill("ZZZZNOTLISTED")
        lookup.press("Enter")
        expect(debt).to_contain_text("No issuer found")
        expect(balances.locator("a")).to_have_count(0)
        debt.get_by_text("Optional private instruments and auction results").click()
        expect(debt.locator("input[type=file]")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width, "SEC archive" if real else "fixture", "common-size statements, comparison, filings, debt search and clearing passed",flush=True)
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_filed_comparison(browser, sys.argv[1].rstrip("/") + "/", "--archive" in sys.argv)
        browser.close()
