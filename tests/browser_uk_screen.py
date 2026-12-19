"""Check UK company filters with synthetic records and no external network access."""
import shutil
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against a local Graphite SEC fixture")
out = Path(sys.argv[2]) if len(sys.argv)>2 else None
if out:
    out.mkdir(exist_ok=True, parents=True)
header = "CompanyNumber,CompanyName,CompanyCategory,CompanyStatus,Jurisdiction,IncorporationDate,SICCode.SicText_1,DissolutionDate"
csv = "\n".join([header, 'SC000001,"Synthetic, North Ltd",ltd,Active,Scotland,30/06/2024,01110,',
    'SC000002,Fixture Ltd,private-unlimited,Dissolved,Scotland,,,2025-01-01',
    'SC000003,Example plc,plc,Active,Scotland,2021-01-01,01110,'] +
    [f"00{i:06d},Synthetic Research {i},ltd,Active,England-Wales,2011-02-01,62012," for i in range(4,15)])
def upload(panel, text):
    panel.get_by_label("Company extract").set_input_files(
        {"name":"local.csv", "mimeType":"text/csv", "buffer":text.encode()})
    panel.get_by_text("Load CSV", exact=True).click()

def check(browser,width):
    page=browser.new_page(viewport={"width":width,"height":900},service_workers="block")
    page.set_default_timeout(6500)
    errors,requests=[],[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    def intercept(route):
        req=route.request
        if req.url.startswith(url):
            return route.continue_()
        if req.url.endswith("/uk-register"):
            headers={"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization, Content-Type"}
            if req.method=="OPTIONS":
                return route.fulfill(status=204,headers=headers)
            requests.append(req.post_data_json)
            return route.fulfill(headers=headers,json={"checked":1782864000000,"profile":{
                "name":"Synthetic Profile","id":"00445790","sic":["01000"],"formed":"2013-01-01",
                "type":"ltd","status":"active","jurisdiction":"wales"}})
        assert "SC000001" not in req.url and "Synthetic" not in (req.post_data or "")
        route.abort()
    page.route("**/*",intercept)
    page.goto(url+"#identity")
    panel=page.locator("#uk-screen")
    expect(panel).to_be_visible()
    panel.get_by_text("Optional UK extract").click()
    panel.get_by_label("Extract date").fill("2026-06-30")
    upload(panel,csv)
    expect(panel).to_contain_text("13 of 13 private companies")
    expect(panel).to_contain_text("1 with missing fields")
    expect(panel).to_contain_text("1 other or unknown")
    rows=panel.locator("tbody tr")
    expect(rows).to_have_count(10)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if out:
        panel.locator("h2").evaluate("e=>e.textContent+=' · Synthetic fixture'")
        panel.evaluate("element=>element.scrollIntoView({block:'start'})")
        page.screenshot(path=out/f"screen-{width}.png")
    panel.get_by_text("Next",exact=True).click()
    expect(rows).to_have_count(3)
    panel.get_by_label("Jurisdiction").select_option("scotland")
    expect(rows).to_have_count(2)
    panel.get_by_label("View",exact=True).select_option("events")
    expect(rows).to_have_count(2)
    assert rows.first.locator("td").all_text_contents()==["2025","0","1"]
    assert rows.last.locator("td").all_text_contents()==["2024","1","0"]
    expect(panel).to_contain_text("1 without incorporation date")
    if out and width==1440:
        panel.evaluate("element=>element.scrollIntoView({block:'start'})")
        page.screenshot(path=out/f"events-{width}.png")
    panel.get_by_label("SIC prefix").fill("011")
    expect(rows).to_have_count(1)
    assert rows.first.locator("td").all_text_contents()==["2024","1","0"]
    panel.get_by_label("View",exact=True).select_option("companies")
    panel.get_by_label("Years since formation").select_option("young")
    expect(rows).to_have_count(1)
    expect(rows.first.locator("a")).to_have_attribute("href",
        "https://find-and-update.company-information.service.gov.uk/company/SC000001")
    panel.get_by_label("Status",exact=True).select_option("dissolved")
    expect(rows).to_have_count(0)
    panel.get_by_text("Reset filters").click()
    panel.get_by_label("Show gaps only").check()
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("SC000002")
    upload(panel,csv.replace("CompanyStatus","HomeAddress"))
    expect(panel).to_contain_text("Import failed")
    expect(rows.first).to_contain_text("SC000002")
    assert not requests
    assert not page.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('SC000001')")
    page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
    page.locator("#uk-query").fill("00445790")
    page.get_by_text("Look up number",exact=True).click()
    page.get_by_text("Add to screener",exact=True).click()
    expect(panel).to_contain_text("14 of 14")
    page.get_by_text("Add to screener",exact=True).click()
    expect(panel).to_contain_text("Number already present")
    assert requests==[{"action":"profile","value":"00445790"}]
    page.evaluate("location.hash='desk'")
    expect(panel).to_be_hidden()
    expect(rows).to_have_count(0)
    expect(panel.get_by_label("Extract date")).to_have_value("")
    assert not errors,errors
    page.close()
    print(width,"UK screener import, consent, filters, paging, privacy and clearing passed")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for size in (1440,1280,1920,2560,3440):
        check(browser,size)
    browser.close()
