"""Check automatic comparison, private precedence and failure recovery on a local report."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a local SEC report")
archive = "--archive" in sys.argv
endpoint = url + "world-indicators.json"


def batch():
    return [[dict(sourceid="2", page=1, pages=1, total=4, lastupdated="2026-01-01"),
             [dict(countryiso3code=code, country=dict(value=code), indicator=dict(id=indicator),
                   date=year, value=value) for (code,year),value in zip(
                       [("CAN","2025"),("CAN","2024"),("USA","2025"),("USA","2024")],values)]]
            for indicator,values in [("TX.VAL.MRCH.CD.WT",[0,30,5,4]),("TM.VAL.MRCH.CD.WT",[10,10,None,4])]]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width":width,"height":960}, service_workers="block")
        calls,errors=[],[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())

        def receive(route):
            calls.append(route.request.url)
            if archive:
                return route.continue_()
            return route.fulfill(json=batch())

        page.route(endpoint,receive)
        page.goto(url+"#desk",wait_until="domcontentloaded")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click(timeout=60000)
        status=page.locator("#economy-status")
        expect(status).to_contain_text("World Bank WDI",timeout=40000)
        a,b=page.locator("#economy-country-a"),page.locator("#economy-country-b")
        a.select_option("CAN")
        b.select_option("USA")
        year=page.locator("#economy-profile-year")
        year.select_option("2025")
        trade=page.locator("#merchandise-balances")
        rows=trade.locator("tbody tr")
        expect(rows).to_have_count(2)
        expect(rows.first.locator("td")).to_have_text(
            ["CAN","554,636,000,000","577,634,000,000","-22,998,000,000","-17,644,000,000"]
            if archive else ["CAN","0","10","-10","-30"])
        expect(trade.locator("a")).to_have_count(2)
        if not archive:
            expect(rows.last.locator("td")).to_have_text(["USA","5","—","—","—"])
        b.select_option("CAN")
        expect(rows).to_have_count(1)
        year.select_option("2024")
        expect(rows.first.locator("td").nth(3)).to_have_text("-5,354,000,000" if archive else "+20")
        edges=page.locator("#country-edges")
        edges.get_by_text("Trade dependencies",exact=False).click()
        expect(edges.get_by_label("Trade JSON")).to_be_hidden()
        totals=edges.get_by_text("View published trade totals")
        totals.click()
        expect(trade).to_be_focused()
        assert len(calls)==1
        page.locator("#global-economy > details > summary").click()
        page.locator("#economy-clear").click()
        expect(rows).to_have_count(0)
        page.locator("#economy-rights").check()
        page.locator("#economy-import").set_input_files(dict(
            name="private.json",mimeType="application/json",buffer=json.dumps(batch()[0]).encode()))
        expect(status).to_contain_text("Imported 4")
        totals.click()
        expect(status).to_contain_text("Private selection preserved")
        expect(trade.locator("a")).to_have_count(0)
        assert len(calls)==1
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"archive" if archive else "fixture","trade balance, annual changes, clearing and privacy passed",flush=True)
        page.close()
    browser.close()
