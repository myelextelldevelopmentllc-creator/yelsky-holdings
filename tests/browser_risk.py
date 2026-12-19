"""Render offline fixtures and verify the source boundaries of the analytical views."""
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit
import math
import shutil
import sys
from playwright.sync_api import sync_playwright, expect


def check(browser, url, out, width, height, before):
    page=browser.new_page(service_workers="block",viewport={"width":width,"height":height})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    # Block all network origins except the local fixture. A later exact route can supply a mock.
    origin=urlsplit(url).netloc
    page.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin else r.abort())
    fixture={"checked":"2026-11-03T11:00:00Z","series":{
        "gdp":[["2026Q1",1.5],["2026Q2",2]],"CPI":[["2026-08",190],["2026-09",200]],
        "unemployment":[["2026-08",2.3],["2026-09",2.4]],
        "payroll":[["2026-09",0]],"t3m":[["2026-11-02",3.3]],"t2y":[["2026-11-02",3.51]],
        "t10y":[["2026-11-02",3.65]],"t30y":[["2026-11-02",4.09]]
    }}
    page.route("https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series",
        lambda route:route.fulfill(json=fixture,headers={"Access-Control-Allow-Origin":"*"}))
    page.goto(url)
    expect(page.locator("#issuer-monitor")).to_be_visible()
    page.evaluate("""() => {
      const label=document.createElement('div');
      label.textContent='SYNTHETIC FIXTURE  /  LOCAL REVIEW';
      label.style.cssText='position:fixed;bottom:0;right:0;background:#242429;color:#C4A36C;padding:3px 8px;font:12px monospace;pointer-events:none;z-index:9999';
      document.body.append(label);
    }""")

    def shot(name):
        if not before:
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width,name)
        page.screenshot(path=out/f"{name}-{width}.png")

    page.locator("#graphite-functions").get_by_text("Economy",exact=True).click()
    expect(page.locator("#treasury-curve")).to_contain_text("+14 bp")
    if not before:
        expect(page.locator("#treasury-curve svg")).to_have_attribute("role","img")
        expect(page.locator("#treasury-curve circle")).to_have_count(4)
        page.locator('[data-series="gdp"] summary').click()
        expect(page.locator('[data-series="gdp"]')).to_contain_text("0.5 percentage points")
    page.locator("#official-series").evaluate("e=>e.scrollIntoView()")
    shot("macro")
    for name in ["universe","watchlist","models","news"]:
        page.evaluate("v=>location.hash=v",name)
        expect(page.locator('[data-route="'+name+'"]')).to_have_attribute("aria-current","page")
        shot(name)
    ledger=[{"quantity":1,"fee":0,"side":"deposit","price":1000},
            {"quantity":5,"fee":0,"side":"buy","key":"0000320193:NASDAQ:AAPL","price":100}]
    page.evaluate("v=>localStorage.setItem('yelsky.terminal.ledger', JSON.stringify(v))",ledger)
    page.locator("#graphite-functions").get_by_text("Portfolio",exact=True).click()
    expect(page.locator("#risk-table h2")).to_contain_text("$900")
    if not before:
        expect(page.locator("#risk-table")).to_contain_text("SIC 35")
        expect(page.locator("#risk-table meter")).to_have_count(2)
        expect(page.locator("#risk-table .risk-panels section").last).to_contain_text("$800")
        rows=["date,return_pct,benchmark_pct"]
        for i in range(90):
            rows.append(f"{date(2026,1,1)+timedelta(days=i)},{math.cos(i*.52)*1.3:.4f},{math.sin(i*.41):.4f}")
        entry=page.locator("#risk-import")
        def upload(data):
            entry.set_input_files({"name":"local-test.csv","mimeType":"text/csv","buffer":"\n".join(data).encode()})
        upload(rows)
        panel=page.locator("#risk-history")
        expect(panel).to_contain_text("90 local session returns")
        expect(panel).to_contain_text("Expected shortfall")
        expect(panel).to_contain_text("Annual tracking error")
        expect(panel.locator("svg")).to_be_visible()
        expect(panel.locator("output")).to_contain_text("%")
        assert entry.evaluate("el=>el.files[0].name")=="local-test.csv"
        shot("risk-study")
        if width==1440:
            slider=panel.get_by_role("slider",name="Inspect portfolio drawdown")
            slider.press("Home")
            page.set_viewport_size({"width":390,"height":900})
            expected_width = max(260, page.locator("#risk-drawdown").evaluate("el => el.clientWidth"))
            assert expected_width < 390
            expect(panel.locator("#risk-drawdown svg")).to_have_attribute("viewBox", f"0 0 {expected_width} 245")
            expect(slider).to_have_value("0")
            page.set_viewport_size({"width":width,"height":height})
            expected_width = max(260, page.locator("#risk-drawdown").evaluate("el => el.clientWidth"))
            assert expected_width > 390
            expect(panel.locator("#risk-drawdown svg")).to_have_attribute("viewBox", f"0 0 {expected_width} 245")
            expect(slider).to_have_value("0")
        page.locator("#risk-hurdle").fill("-100")
        expect(panel).to_contain_text("Use an annual hurdle")
        expect(panel.locator("svg")).to_have_count(0)
        page.locator("#risk-hurdle").fill("3")
        expect(panel.locator("svg")).to_be_visible()
        upload(rows+[rows[-1]])
        expect(panel).to_contain_text("unique")
        expect(panel.locator("svg")).to_have_count(0)
        upload(rows)
        expect(panel.locator("svg")).to_be_visible()
        panel.get_by_text("Clear returns",exact=True).click()
        expect(panel).to_contain_text("No return history loaded")
        expect(panel.locator("svg")).to_have_count(0)
        assert entry.evaluate("el=>el.files.length")==0
        assert page.evaluate("JSON.parse(localStorage.getItem('yelsky.terminal.ledger'))")==ledger
    else:
        shot("risk-study")
    assert not errors,errors
    print(width,"Macro, scan, watchlist, valuation, news and risk passed",flush=True)
    page.close()


if __name__=="__main__":
    url,out=sys.argv[1],Path(sys.argv[2])
    assert urlsplit(url).hostname=="127.0.0.1"
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        for w,h in [(1280,800),(1440,900),(1920,1080),(2560,1440),(3440,1440),(390,900)]:
            check(browser,url,out,w,h,"--before" in sys.argv)
        browser.close()
