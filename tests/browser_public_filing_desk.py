"""Use loopback data only. Optional argument is a second public SEC site archive."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url=sys.argv[1].rstrip("/")+"/"
if urlsplit(url).hostname!="127.0.0.1":
    raise SystemExit("Use a loopback site.")
archive=Path(sys.argv[2]) if len(sys.argv)>2 else None
cik="0000038264" if archive else "0000320193"
path="index-financials/"+cik+".json"
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280,1440,1920,2560,3440):
        p=browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        p.set_default_timeout(10000)
        errors,calls,held=[],[],[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        def history(route):
            calls.append(route.request.url)
            if len(calls)==4:
                held.append(route)
                return
            if len(calls)==3:
                return route.fulfill(json={"as_of":"2099-01-01","history":[]})
            if archive:
                if len(calls)==1:
                    return route.continue_()
                return route.fulfill(json=json.loads((archive/path).read_text()))
            response=route.fetch()
            data=response.json()
            for i,h in enumerate(data["history"]):
                for receipt in h["evidence"].values():
                    receipt["accession"]=f"0000320193-26-{i+1:06d}"
            if len(calls)==2:
                data["history"][0]["values"]["revenue"]=0
                if "value" in data["history"][0]["evidence"]["revenue"]:
                    data["history"][0]["evidence"]["revenue"]["value"]=0
            route.fulfill(response=response,json=data)
        p.route(url+path,history)
        p.goto(url+"#models",wait_until="domcontentloaded")
        search=p.get_by_role("searchbox",name="Find company for financial model")
        expect(search).to_be_visible(timeout=60000)
        def open_company(ticker):
            search.fill(ticker)
            p.get_by_role("button",name="Open model",exact=True).click()
            p.get_by_role("tab",name="Extended research").click()
            expect(panel).to_contain_text(ticker+" · SEC snapshot")
        panel=p.locator("#public-filing-desk")
        open_company("FWDI" if archive else "AAPL")
        expect(p.locator("#sec-compare input[type=file]")).to_be_hidden()
        compare=panel.get_by_text("Compare with published annual data")
        compare.click()
        if archive:
            expect(panel).to_contain_text("-168,427,525")
            expect(panel).to_contain_text("-8,392,420")
            expect(panel.get_by_text("Value changed",exact=True)).to_have_count(2)
            expect(panel.locator("tr").filter(has_text="interest expense").first).to_contain_text("49,143")
        else:
            expect(panel).to_contain_text("Value changed")
        expect(panel).to_contain_text("cannot establish a restatement")
        compare.click()
        expect(panel).to_contain_text("unavailable or invalid")
        expect(panel).not_to_contain_text("Value changed")
        # A click may finish before Playwright receives the intercepted request.
        with p.expect_request(url+path) as pending:
            compare.click()
        expect(panel).to_contain_text("Checking published")
        cutoff=panel.get_by_label("Filed before")
        cutoff.fill("2024-01-01")
        assert len(held)==1 and held[0].request==pending.value
        with p.expect_event("requestfinished",predicate=lambda req:req==pending.value):
            held[0].fulfill(json={})
        expect(panel).not_to_contain_text("Checking published")
        expect(panel).not_to_contain_text("unavailable or invalid")
        if archive:
            open_company("LCID")
            exhibit=panel.get_by_text("Check subsidiary exhibits")
            exhibit.click()
            expect(panel).to_contain_text("Lucid USA, Inc.")
            expect(panel).to_contain_text("Unreviewed")
            expect(panel.get_by_text("Exhibit 21 ↗")).to_have_attribute("href",
                "https://www.sec.gov/Archives/edgar/data/1811210/000162828026011053/fy25form10-kxex211.htm")
            cutoff.fill("2026-02-25")
            exhibit.click()
            expect(panel).to_contain_text("No matching Exhibit 21")
            expect(panel).not_to_contain_text("Lucid USA")
            open_company("MSFT")
            expect(panel).not_to_contain_text("Lucid USA")
            link=panel.get_by_text("0001193125-26-436133",exact=True)
            expect(link).to_have_attribute("href",
                "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm")
            cutoff.fill("2026-10-28")
            expect(link).to_have_count(0)
            cutoff.fill("2026-10-29")
            expect(link).to_have_count(1)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"archive" if archive else "fixture","filings, comparison, invalidation and cutoffs passed",flush=True)
        p.close()
    browser.close()
