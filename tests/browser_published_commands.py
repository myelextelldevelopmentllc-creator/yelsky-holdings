"""Published desk navigation with the local report and optional saved public response."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url=sys.argv[1].rstrip("/")+"/"
if urlsplit(url).hostname!="127.0.0.1":
    raise SystemExit("Loopback reports only.")
archive=len(sys.argv)>2
receipt=json.loads(Path(sys.argv[2]).read_text()) if archive else {
    "checked":"2026-01-29T21:00:00Z","series":{
        "t2y":[["2026-01-28",3]],"openings":[["2025-10",10]],"wti":[["2026-01-28",50]],
        "income":[["2024",120]],"CPI":[["2025-11",110]],"cme":[["2026-01-28",1]]}}
assert set(receipt)=={"series","checked"}
world=[[dict(sourceid="2",page=1,pages=1,total=1,lastupdated="2026-01-01"),
        [dict(countryiso3code="CAN",country={"value":"Canada"},indicator={"id":"TX.VAL.MRCH.CD.WT"},
              date="2025",value=5)]]]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280,1440,1920,2560,3440):
        page=browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        errors,us,global_calls=[],[],[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        def public(route):
            assert "authorization" not in route.request.headers
            us.append(route.request.url)
            route.fulfill(json=receipt,headers={"Access-Control-Allow-Origin":"*"})
        def international(route):
            global_calls.append(route.request.url)
            assert "authorization" not in route.request.headers
            if archive:
                return route.continue_()
            route.fulfill(json=world)
        page.route("https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series",public)
        page.route(url+"world-indicators.json",international)
        page.goto(url+"#models",wait_until="domcontentloaded")
        expect(page.get_by_role("searchbox",name="Find company for financial model")).to_be_visible(timeout=60000)
        query=page.locator("#terminal-command-query")
        def command(text,code):
            page.keyboard.press("Control+k")
            query.fill(text)
            expect(page.locator("#terminal-command-results [aria-selected=true]")).to_contain_text(code+" ·")
            query.press("Enter")
            expect(page.locator("#terminal-command")).to_be_hidden()
        area=page.locator("#official-series")
        for text,code,metric in [("? RATES","RATES","t2y"),("MACRO LABOR","LABOR","openings"),
                                 ("? ENERGY","ENERGY","wti"),("? HOUSING","HOUSING","income"),
                                 ("? PRICES","PRICES","CPI"),("? ENV","ENV","cme")]:
            command(text,code)
            expect(area).to_be_focused()
            expect(area.locator('[data-series="'+metric+'"]')).to_be_visible()
            if code!="RATES":
                expect(area.locator("[data-series=t2y]")).to_be_hidden()
            panel=page.locator("#published-"+code.lower())
            if panel.count():
                expect(panel).to_have_attribute("open","")
                expect(panel).to_be_visible()
        command("MACRO","MACRO")
        # Returning to Economy retains the current group; the all-indicators
        # option is still available without a second provider request.
        group=area.get_by_label("Indicator group",exact=True)
        expect(group).to_have_value("Environment")
        group.select_option("All indicators")
        expect(area.locator("[data-series=t2y]")).to_be_visible()
        expect(area.locator("[data-series=income]")).to_be_visible()
        assert len(us)==1,us
        command("? WDI","WDI")
        expect(page.locator("#global-economy")).to_be_focused()
        expect(page.locator("#economy-status")).to_contain_text("World Bank WDI",timeout=30000)
        command("MACRO WDI","WDI")
        assert len(global_calls)==1
        page.locator("#global-economy > details > summary").click()
        page.locator("#economy-clear").click()
        page.locator("#economy-rights").check()
        command("? WDI","WDI")
        expect(page.locator("#economy-rights")).to_be_checked()
        assert len(global_calls)==1 and len(us)==1
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"archive" if archive else "fixture","keyboard navigation, focus, reuse and private mode passed",flush=True)
        if not archive:
            # The end of the survey window predates the public Census release.
            # A receipt from the day before release must withhold the 2024 row.
            receipt["checked"]="2026-01-28T21:00:00Z"
            page.goto(url+"#models")
            page.reload()
            expect(page.get_by_role("searchbox",name="Find company for financial model")).to_be_visible()
            command("? HOUSING","HOUSING")
            income=area.locator('[data-metric="income"]')
            expect(income).to_be_visible()
            expect(income).to_contain_text("Unavailable in this refresh")
            expect(income.locator("[data-series=income]")).to_have_count(0)
            assert len(us)==2 and not errors, (us,errors)
            receipt["checked"]="2026-01-29T21:00:00Z"
        page.close()
    browser.close()
