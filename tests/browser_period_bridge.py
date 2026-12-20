"""A synthetic gap and archived SEC controls, restricted to loopback."""
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run locally only")
archive = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440,1280,1920,2560,3440,390):
        page=browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        page.set_default_timeout(20000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",lambda route:route.continue_() if route.request.url.startswith(url) else route.abort())
        page.goto(url+"#models")
        search=page.get_by_role("searchbox",name="Find company for financial model")
        expect(search).to_be_visible(timeout=60000)
        panel=page.locator("#period-bridge")
        def select(symbol):
            search.fill(symbol)
            page.get_by_role("button",name="Open model",exact=True).click()
            panel.locator("summary").first.click()
        select("AAPL")
        if archive:
            expect(panel).to_contain_text("0000320193-26-000020")
            expect(panel).to_contain_text("0000320193-26-000026")
            first=panel.locator("tbody tr").first
            for i,amount in enumerate(["478,834,000,000","109,417,000,000","364,357,000,000","114,477,000,000"],1):
                expect(first.locator("td").nth(i)).to_have_text(amount)
            if width==1440 and len(sys.argv)>3 and not sys.argv[3].startswith("--"):
                panel.screenshot(path=sys.argv[3])
            first.locator("summary").click()
            expect(first).to_contain_text("2025-09-28 to 2026-06-27")
            expect(first).to_contain_text("RevenueFromContractWithCustomerExcludingAssessedTax")
            view=panel.get_by_label("Period comparison")
            view.select_option("Balance")
            expect(panel).to_contain_text("404,548,000,000")
            expect(panel).to_contain_text("383,266,000,000")
            expect(panel).not_to_contain_text("Derived Q4")
            view.select_option("Cash")
            expect(panel).to_contain_text("28,101,000,000")
            view.select_option("TTM")
            expect(panel).to_contain_text("No reconciled")
            select("MSFT")
            expect(panel).not_to_contain_text("0000320193")
            expect(panel).to_contain_text("92,279,000,000")
            view.select_option("TTM")
            for amount in ("66,987,000,000","18,633,000,000","25,663,000,000","59,957,000,000"):
                expect(panel).to_contain_text(amount)
            expect(panel.locator("tbody a")).to_have_count(4)
            view.select_option("Flows")
            if "--receipts" in sys.argv:
                for amount in ("346,445,000,000", "234,394,000,000", "163,191,000,000",
                               "142,631,000,000", "195,878,000,000", "135,921,000,000",
                               "59,957,000,000"):
                    expect(panel).to_contain_text(amount)
                revenue = panel.locator("tbody tr").first
                revenue.locator("summary").click()
                expect(revenue).to_contain_text("2025-07-01 to 2025-09-30")
                expect(revenue).to_contain_text("2026-07-01 to 2026-09-30")
                expect(revenue.locator("a")).to_have_count(3)
                for index, accession in enumerate(("0001193125-26-323660", "0001193125-26-436133",
                                                   "0001193125-26-436133")):
                    expect(revenue.locator("a").nth(index)).to_have_attribute("href",
                        "https://www.sec.gov/Archives/edgar/data/789019/" +
                        accession.replace("-", "") + "/" + accession + "-index.htm")
            else:
                # The legacy archive predates comparative filing receipts.
                expect(panel).to_contain_text("No compatible fiscal and comparative receipts")
        else:
            expect(panel).to_contain_text("unavailable")
            expect(panel.locator("a")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"AAPL FY, Q4, balances, cash, MSFT TTM and issuer switch passed" if archive else "missing receipts withheld",flush=True)
        page.close()
    browser.close()
