"""Exercise real WTO trade and WDI country controls, plus private fixture isolation."""
import csv
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1].rstrip("/")+"/"
online = url.startswith("https:")
trade = ("TX.VAL.MRCH.CD.WT","TM.VAL.MRCH.CD.WT")


def fixture(route):
    assert "authorization" not in route.request.headers
    meta = dict(sourceid="2",page=1,pages=1,total=3,lastupdated="2026-01-06")
    route.fulfill(json=[[meta,[{"countryiso3code":code,"country":{"value":code},"indicator":{"id":series},
                                "date":"2024","value":n} for code,n in [("USA",5),("CAN",0),("WLD",12)]]]
                        for series in trade])


def check(browser,width):
    page=browser.new_page(viewport={"width":width,"height":910})
    errors=[]
    page.on("pageerror",lambda e:errors.append(e.name))
    if not online:
        page.route("**/world-indicators.json",fixture)
    page.goto(url+"#desk",wait_until="domcontentloaded",timeout=90000)
    page.get_by_role("button",name="MACRO · Economy",exact=True).click(timeout=130000)
    page.locator("#economy-official").click()
    status=page.locator("#economy-status")
    expect(status).to_contain_text("World Bank WDI",timeout=35000)
    print(width,status.inner_text(),flush=True)
    ind=page.locator("#economy-indicator")
    for series in trade:
        ind.select_option(series,timeout=5000)
        page.locator("#economy-year").select_option("2024")
        page.locator("#economy-search").fill("")
        count=page.locator("#economy-results tbody tr").count()
        assert count>=150 if online else count==2,count
        page.locator("#economy-search").fill("USA")
        expect(page.locator("#economy-results tbody tr")).to_have_count(1)
        expect(page.locator("#economy-results tbody")).not_to_contain_text("Not reported")
        print(width,series,count,page.locator("#economy-coverage").inner_text(),flush=True)
    page.locator("#economy-country-a").select_option("USA")
    page.locator("#economy-country-b").select_option("CAN")
    page.locator("#economy-profile-year").select_option("2024")
    expect(page.locator("#economy-profile-table")).to_contain_text("Merchandise imports")
    if not online and width >= 1280:
        receipts = page.locator("#economy-profile-receipts")
        receipts.locator("summary").click()
        expect(receipts.locator("tbody tr")).to_have_count(20)
        expect(receipts.locator("a").first).to_have_attribute("href","https://data.worldbank.org/indicator/"+trade[0])
        page.locator("#economy-profile-span").select_option("3")
        with page.expect_download() as export:
            page.locator("#economy-profile-export").click()
        with open(export.value.path(),encoding="utf-8-sig") as stream:
            rows=list(csv.DictReader(stream))
        assert len(rows)==20 and {r["economy"] for r in rows}=={"USA","CAN"}
        assert all(r["start_year"]=="2021" and r["end_year"]=="2024" and r["change"]=="" for r in rows)
        zero=next(r for r in rows if r["economy"]=="CAN" and r["indicator"]==trade[0])
        assert zero["end_value"]=="0" and zero["status"]=="Start absent"
        assert zero["end_updated"]=="2026-01-06" and zero["start_updated"]==""
        assert all(r["url"].endswith("/"+r["indicator"]) for r in rows)
        assert any(r["end_value"]=="" and r["status"]=="End absent" for r in rows)
        page.locator("#economy-profile-span").select_option("1")
        print(width,"WDI profile receipts, CSV, absent inputs and zero passed",flush=True)
    page.locator("#economy-screen-series-0").select_option(trade[0])
    page.locator("#economy-screen-value-0").fill("0")
    page.locator("#economy-screen-run").click()
    expect(page.locator("#economy-screen-results")).to_contain_text("CAN")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("location.hash='atlas'")
    expect(page.locator("#atlas-legend")).to_contain_text("Merchandise imports")
    expect(page.locator("#atlas-detail")).to_contain_text("USA")
    page.locator("#atlas-macro").click()
    if not online:
        page.route("**/world-indicators.json",lambda r:r.abort())
        page.locator("#economy-official").click()
        expect(status).to_contain_text("Previous valid batch retained")
        expect(ind).to_have_value(trade[1])
    page.locator("#global-economy > details > summary").click()
    page.locator("#economy-clear").click()
    expect(page.locator("#economy-results tbody tr")).to_have_count(0)
    expect(page.locator("#economy-profile-export")).to_have_count(0)
    assert not errors,errors
    page.close()


with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440,390):
        check(browser,width)
    if url.startswith("http://127.0.0.1:"):
        from browser_crop_trade import check_crop_trade
        check_crop_trade(browser, url)
        from browser_agriculture import check_agriculture
        check_agriculture(browser, url)
    browser.close()
