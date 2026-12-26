"""Verify real published indicators or simulate owner/stale/error states locally."""
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1].rstrip("/")+"/"
online = url.startswith("https:")
host = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/"
stamp = "2026-12-17T00:00:00Z"


def fixture(route):
    headers={"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization"}
    if route.request.method=="OPTIONS":
        return route.fulfill(status=204,headers=headers)
    if route.request.url in (host+"uk-register",host+"availability"):
        for token,code in (("b",401),("c",403)):
            if route.request.headers.get("authorization")=="Bearer "+token*64:
                return route.fulfill(status=code,headers=headers,body="private rejection detail")
    if route.request.url == host+"uk-register":
        assert route.request.headers.get("authorization")=="Bearer "+"a"*64
        action=route.request.post_data_json["action"]
        if action=="search":
            return route.fulfill(json={"checked":1700000000000,"matches":[{"name":"Fixture","id":"00445790","status":"active"}]},headers=headers)
        if action=="profile":
            return route.fulfill(json={"checked":1700000000000,"profile":{"name":"Fixture","id":"00445790","sic":["01000"],"nextAccounts":"2026-06-01"}},headers=headers)
        return route.fulfill(json={"id":"00445790","checked":1700000000000,"total":1,"charges":[{"number":3,"status":"satisfied"}]},headers=headers)
    if route.request.url == host+"series":
        assert "authorization" not in route.request.headers
        return route.fulfill(json={"checked":stamp, "series":{"gdp":[["2025Q1",0],["2025Q2",2.4]],
            "CPI":[["2025-01",345.2]],"payroll":[["2025-09",0]],"openings":[["2025-09",8]],"other":"excluded",
            "t3m":[["2025-01-02",4]],"t2y":[["2025-01-02",4.3],["2025-01-03",5]],
            "t10y":[["2025-01-02",4.1]],"t30y":[["2025-01-02",4.6]]}},headers=headers)
    assert route.request.url == host+"availability"
    if route.request.headers["authorization"] != "Bearer "+"a"*64:
        return route.fulfill(status=403,headers=headers)
    route.fulfill(json={"checked":stamp,"sources":{"EIA":"403","BLS":"series","OpenAI":"metadata"}},headers=headers)


def check(browser,width):
    context = browser.new_context(viewport={"width":width,"height":910})
    page = context.new_page()
    errors=[]
    page.on("pageerror",lambda err:errors.append(err.name))
    if not online:
        newer = width == 390
        page.clock.set_fixed_time("2026-12-24T00:00:00Z" if newer else "2026-12-19T00:00:00Z")
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.route(host+"**",fixture)
    page.goto(url+"#storage",wait_until="domcontentloaded",timeout=90000)
    panel = page.locator("#provider-status")
    panel.locator("summary").first.click(timeout=130000)
    inspect=panel.get_by_text("Check connections",exact=True)
    inspect.click()
    expect(panel).to_contain_text("Public coverage only",timeout=16000)
    assert panel.locator(".source-line").count()>0
    assert page.evaluate("localStorage.getItem('yelsky.quote.device')") is None
    if not online:
        settings=page.locator("#private-feed-settings")
        settings.locator("summary").click()
        settings.get_by_text("Set up private feeds",exact=True).click()
        code=settings.locator("input")
        expect(code).to_be_visible()
        assert page.evaluate("localStorage.getItem('yelsky.quote.device')")!=code.input_value()
        settings.get_by_text("Forget price access").click()
        assert page.evaluate("localStorage.getItem('yelsky.quote.device')") is None
        page.evaluate("location.hash='identity'")
        field=page.locator("#uk-query")
        field.fill("A & B")
        field.press("Enter")
        expect(page.locator("#uk-register [role=status] a")).to_have_attribute("href",
            "https://find-and-update.company-information.service.gov.uk/search/companies?q=A%20%26%20B")
        field.fill("00445790")
        page.locator("#uk-register").get_by_text("Look up number").click()
        expect(page.locator("#uk-register [role=status] a")).to_have_count(3)
        for token in ("b","c"):
            page.evaluate("v=>localStorage.setItem('yelsky.quote.device',v.repeat(64))",token)
            field.fill("A & B")
            field.press("Enter")
            links=page.locator("#uk-register [role=status] a")
            expect(links).to_have_attribute("href",
                "https://find-and-update.company-information.service.gov.uk/search/companies?q=A%20%26%20B")
            field.fill("00445790")
            page.locator("#uk-register").get_by_text("Look up number").click()
            expect(links).to_have_count(3)
            expect(links.last).to_have_attribute("href",
                "https://find-and-update.company-information.service.gov.uk/company/00445790/charges")
            page.evaluate("location.hash='storage'")
            panel.locator("summary").first.click()
            inspect.click()
            expect(panel).to_contain_text("Public coverage only")
            expect(panel).to_contain_text("2025Q2")
            for value in ("private rejection detail","Owner approval required for this browser",token*64):
                expect(page.locator("body")).not_to_contain_text(value)
            if token=="b":
                page.evaluate("location.hash='identity'")
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        inspect.click()
        expect(panel).to_contain_text("2 of 3")
        expect(panel).to_contain_text("HTTP 403")
        expect(panel).to_contain_text("No durations recorded")
        headers={"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization"}
        record={"checked":stamp,
                "sources":{"EIA":"403","BLS":"series","SEC":"sample","OpenAI":"metadata","WTO":"429"},
                "issues":{"EIA":"gateway"},"elapsed_ms":{"BLS":0,"WTO":711,"EIA":190},
                "coverage":{"EIA":[0,1],"BLS":[18,18]}}
        receipt=record

        def status(route):
            if route.request.method=="OPTIONS":
                return route.fulfill(status=204,headers=headers)
            assert route.request.headers["authorization"]=="Bearer "+"a"*64
            route.fulfill(json=receipt,headers=headers)

        page.route(host+"availability",status)
        inspect.click()
        expect(panel).to_contain_text("3 of 5")
        expect(panel).to_contain_text("Gateway response")
        expect(panel).to_contain_text("Credential status unconfirmed")
        expect(panel).to_contain_text("18/18 public fields · 0 ms")
        expect(panel).to_contain_text("Rate limited at last check · 711 ms")
        expect(panel).to_contain_text("refresh overdue")
        scope=panel.get_by_role("combobox",name="Show checks")
        for name,count in (("coverage",2),("review",2),("sample",1),("metadata",1),("all",5)):
            scope.select_option(name)
            expect(panel.locator(".source-line")).to_have_count(count)
            expect(panel).to_contain_text(str(count)+" shown")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        for change in ({"sources":{"private-body":"check"}},{"checked":"2026-02-31T00:00:00Z"},
                       {"elapsed_ms":{"WTO":True}},{"coverage":{"BLS":[2,1]}},{"issues":{"WTO":"private-body"}},
                       {"checked":"2099-01-01T00:00:00Z"},{"sources":{"SEC":["sample"]}}):
            receipt={**record,**change}
            inspect.click()
            expect(panel).to_contain_text("Provider report unavailable")
            expect(panel.locator(".source-line")).to_have_count(0)
            expect(panel).not_to_contain_text("private-body")
            expect(scope).not_to_be_visible()
        receipt=record
        inspect.click()
        expect(panel).to_contain_text("3 of 5")
        peer=page.context.new_page()
        peer.route("**/*", lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        peer.goto(url+"#storage",wait_until="domcontentloaded")
        peer.evaluate("localStorage.removeItem('yelsky.quote.device')")
        expect(panel.locator(".source-line")).to_have_count(0)
        expect(panel).not_to_contain_text("Gateway response")
        expect(scope).not_to_be_visible()
        peer.close()
        page.unroute(host+"availability",status)
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        page.evaluate("location.hash='identity'")
        uk=page.locator("#uk-register")
        query=uk.locator("#uk-query")
        query.fill("Fixture")
        query.press("Enter")
        uk.get_by_text("Fixture · 00445790").click()
        expect(uk).to_contain_text("2026-06-01")
        uk.get_by_text("Registered charges",exact=True).click()
        expect(uk).to_contain_text("Charge · 3 · satisfied")
        query.fill("Other")
        expect(uk).not_to_contain_text("00445790")
        query.fill("00445790")
        uk.get_by_text("Look up number").click()
        expect(uk).to_contain_text("01000")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("location.hash='desk'")
    if not online:
        expect(query).to_have_value("")
    expect(panel.locator(".source-line")).to_have_count(0)
    page.get_by_role("button",name="MACRO · Economy",exact=True).click()
    area=page.locator("#official-series")
    expect(area.locator("[data-series]").first).to_be_visible(timeout=20000)
    rows=area.locator("[data-series]").count()
    assert 3<=rows<=27,rows
    # The six JOLTS rows cite level and rate series separately from the cards.
    cards = area.locator("[data-metric]")
    expect(cards).to_have_count(27)
    assert cards.evaluate_all("""cards => cards.every(card =>
        card.querySelectorAll('a').length === 1 && card.querySelector('a').protocol === 'https:')""")
    labor = area.locator("#published-labor")
    expect(labor.locator("tbody tr")).to_have_count(6)
    links = labor.locator("tbody a").evaluate_all("items => items.map(a => a.href)")
    assert links == [
        f"https://data.bls.gov/timeseries/JTS000000000000000{measure}{unit}"
        for measure in ("JO", "HI", "TS", "QU", "LD", "OS") for unit in ("L", "R")
    ], links
    print(width, "27 card citations and 12 JOLTS links verified", flush=True)
    select=area.get_by_label("Indicator group")
    select.select_option(label="Jobs and wages")
    expect(area.locator('[data-metric="gdp"]')).to_be_hidden()
    expect(area.locator('[data-metric="openings"]')).to_be_visible()
    select.select_option(label="All indicators")
    if not online:
        expect(page.locator("#treasury-curve")).to_contain_text("-20 bp")
        select.select_option(label="Energy")
        expect(page.locator("#treasury-curve")).to_be_hidden()
        expect(area.locator('[data-metric="cityPower"]')).to_be_visible()
        select.select_option(label="All indicators")
        expect(area).to_contain_text("refresh overdue")
        table=area.locator('[data-reference="power"]')
        expect(table.locator("strong")).to_have_text("18.64" if newer else "18.17")
        expect(table).to_contain_text("2026-12-22" if newer else "2026-11-24")
        expect(table).to_contain_text("2026-10" if newer else "2026-09")
        expect(table.locator("a")).to_have_attribute("href","https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03")
        table.locator("summary").click()
        expect(table).to_contain_text("2026-05" if newer else "2026-04")
        expect(area).to_contain_text("Unavailable in this refresh")
        expect(area.locator('[data-series="payroll"] strong')).to_have_text("0")
        area.locator('[data-series="gdp"] summary').click()
        expect(area).to_contain_text("2025Q1")
        page.route(host+"series",lambda r:r.fulfill(json={"checked":stamp,"series":{"power":[["2026-10",19.01]]}},
            headers={"Access-Control-Allow-Origin":"*"}))
        page.locator("#load-series").click()
        expect(area.locator('[data-series="power"] strong')).to_have_text("19.01")
        expect(table).to_have_count(0)
        page.route(host+"series",lambda r:r.abort())
        page.locator("#load-series").click()
        expect(area).to_contain_text("Indicator refresh unavailable")
        expect(area.locator("[data-series]")).to_have_count(0)
    else:
        for key in ("wti","brent","gas","cityPower","m2","fedFunds"):
            expect(area.locator('[data-series="'+key+'"]')).to_be_visible()
        expect(page.locator("#treasury-curve")).to_be_visible()
        if not area.locator('[data-series="power"]').count():
            expect(area.locator('[data-reference="power"]')).to_contain_text("Published table")
        print(width,"EIA reference or direct feed, energy, rates, Treasury curve and M2 verified",flush=True)
        expect(area).not_to_contain_text("overdue")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if not online and width >= 1280:
        def go(command):
            page.keyboard.press("Control+k")
            field=page.locator("#terminal-command-query")
            field.fill(command)
            expect(page.locator("#terminal-command-results [aria-selected=true]")).to_have_count(1)
            field.press("Enter")
            expect(page.locator("#terminal-command")).to_be_hidden()

        go("AAPL DES")
        for command, target in [
            ("? coverage issuer", "coverage-desk"),
            ("? GDP forecast", "growth-forecast"),
            ("? batch validation", "issuer-checks"),
            ("? extract SEC", "evidence-tables"),
            ("? financial question", "research-screen"),
            ("? balance digest", "brain-filing-digest"),
            ("? filing alerts", "filing-monitor"),
            ("? airport distance", "port-distance"),
            ("? listing crosswalk", "entity-crosswalk"),
        ]:
            go(command)
            dest=page.locator("#"+target)
            expect(dest).to_be_visible()
            assert dest.evaluate("""el => (el.tagName !== 'DETAILS' || el.open) &&
                (el === document.activeElement || el.contains(document.activeElement))"""), target
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), target
        print(width,"Nine desktop commands reached the corresponding public research panel",flush=True)
    assert not errors,errors
    print(width,rows,"official series, Macro navigation and provider privacy passed",flush=True)
    context.close()


with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440,390):
        check(browser,width)
    if url.startswith("http://127.0.0.1:"):
        from browser_futures_curve import check_futures_curve
        check_futures_curve(browser, url)
        from browser_research_routes import check_research_routes
        check_research_routes(browser, url)
    browser.close()
