"""Browser checks for isolated markets, regional tracking and paired research.
Hosted checks use two temporary contexts and delete their synthetic snapshot.
"""
import json
import re
import sys
import shutil
import time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

HOST = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/"
URL = sys.argv[1].rstrip("/")+"/"
online = URL.startswith("https://")
storage = {}


def fixture(route):
    request = route.request
    path = urlparse(request.url).path.strip("/")
    headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Authorization, If-Match, Content-Type",
               "Access-Control-Allow-Methods":"GET, PUT, DELETE"}
    if request.method == "OPTIONS":
        return route.fulfill(status=204,headers=headers)
    if path in ("board","market"):
        return route.fulfill(body="<p>Fixture</p>",content_type="text/html")
    status = 200
    if path == "vault":
        auth = request.headers["authorization"]
        assert len(auth) == 50
        item = storage.get(auth,{})
        if request.method == "GET":
            status = 200 if item else 404
        elif request.headers.get("if-match") != '"'+str(item.get("revision",0))+'"':
            status = 409
        elif request.method == "DELETE":
            storage.pop(auth)
            status = 204
        else:
            assert "synthetic" not in request.post_data
            item = {"revision":item.get("revision",0)+1,"box":request.post_data}
            storage[auth] = item
    elif path=="vessels":
        now=int(time.time()*1000)
        item={"kind":path,"rows":[{"id":"MMSI 230123456","time":now,"lon":25,"lat":60,"knots":0,
            "ship":{"name":"SYNTHETIC","destination":"TEST PORT","draught":6.8,"eta":"12-31 08:15","updated":now}}],
            "retrieved":now,"interval":60}
    else:
        item = {"kind":path,"rows":[{"id":"Train 123" if path=="trains" else "ABC123","lon":25,"lat":60,"time":int(time.time()*1000)}],
                "retrieved":int(time.time()*1000),"interval":60}
    route.fulfill(status=status,body=json.dumps(item) if status!=204 else "",content_type="application/json",headers=headers)


def vault(first,second):
    for page in (first,second):
        page.evaluate("location.hash='storage'")
        expect(page.locator("#pairing-code")).to_be_visible(timeout=20000)
    first.evaluate("""() => {
      localStorage.setItem('yelsky.note.test','synthetic 1');
      localStorage.setItem('unrelated.private','excluded');
    }""")
    first.locator("#vault-create").click()
    code=first.locator("#pairing-code").input_value()
    assert len(code)==86
    def check(page,text):
        expect(page.locator("#device-vault [role=status]")).to_contain_text(text,timeout=30000)
    first.locator("#vault-save").click()
    check(first,"version 1")
    try:
        field=second.locator("#pairing-code")
        field.fill(("A" if code[0]!="A" else "B")+code[1:])
        second.locator("#vault-restore").click()
        check(second,"Cannot authenticate")
        field.fill(code)
        second.locator("#vault-restore").click()
        check(second,"version 1")
        assert second.evaluate("localStorage.getItem('yelsky.note.test')")== "synthetic 1"
        assert second.evaluate("localStorage.getItem('unrelated.private')") is None
        second.evaluate("localStorage.setItem('yelsky.note.test','synthetic 2')")
        second.locator("#vault-save").click()
        check(second,"version 2")
        first.locator("#vault-save").click()
        check(first,"vault changed")
    finally:
        first.locator("#vault-restore").click()
        check(first,"Restored")
        first.locator("#vault-delete").click()
        check(first,"deleted")
    assert first.locator("#pairing-code").input_value()==""
    assert first.evaluate("localStorage.getItem('yelsky.note.test')")=="synthetic 2"
    second.locator("#vault-restore").click()
    check(second,"No snapshot")
    second.locator("#vault-lock").click()
    assert not storage
    print("Two independent browsers: encrypted transfer, wrong key, exclusions, conflict, restore, lock and delete passed")


def automatic(first,second):
    def check(page,text):
        expect(page.locator("#device-vault [role=status]")).to_contain_text(text,timeout=30000)
    def value(page,key,expected):
        limit=time.monotonic()+35
        while time.monotonic()<limit:
            if page.evaluate("(k)=>localStorage.getItem(k)",key)==expected:
                return
            page.wait_for_timeout(250)
        raise AssertionError("Automatic transfer did not arrive")
    def wake(page):
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    first.locator("#vault-create").click()
    code=first.locator("#pairing-code").input_value()
    first.locator("#vault-save").click()
    check(first,"version 1")
    try:
        second.locator("#pairing-code").fill(code)
        second.locator("#vault-restore").click()
        check(second,"Restored")
        for page in (first,second):
            page.locator("#vault-auto").click()
            check(page,"checked")
            assert not page.locator("#pairing-code").input_value()
        first.evaluate("localStorage.setItem('yelsky.note.test','automatic')")
        wake(first)
        check(first,"version 2")
        wake(second)
        value(second,"yelsky.note.test","automatic")
        second.reload(timeout=90000)
        check(second,"checked")
        second.evaluate("localStorage.setItem('yelsky.note.second','device 2')")
        wake(second)
        check(second,"version 3")
        wake(first)
        value(first,"yelsky.note.second","device 2")
        if not online:
            second.context.set_offline(True)
            second.evaluate("localStorage.setItem('yelsky.note.test','offline')")
            first.evaluate("localStorage.setItem('yelsky.note.test','online')")
            wake(first)
            check(first,"version 4")
            second.context.set_offline(False)
            wake(second)
            check(second,"Sync paused")
            value(second,"yelsky.note.test","offline")
            second.locator("#vault-pause").click()
            check(second,"checked")
            value(second,"yelsky.note.test","online")
        second.evaluate("localStorage.removeItem('yelsky.note.second')")
        wake(second)
        second.wait_for_timeout(1800)
        wake(first)
        value(first,"yelsky.note.second",None)
    finally:
        second.context.set_offline(False)
        for page in (first,second):
            page.locator("#vault-lock").click()
            check(page,"Locked")
        first.locator("#pairing-code").fill(code)
        first.locator("#vault-restore").click()
        check(first,"Restored")
        first.locator("#vault-delete").click()
        check(first,"deleted")
    print("Automatic encrypted transfer, reload, reverse sync, record deletion and lock passed")


def market(page):
    page.evaluate("location.hash='desk'")
    page.locator("#market-board summary").click()
    for view in ("stocks","sectors","crypto","fx","calendar","chart"):
        page.locator(f'#market-board [data-market="{view}"]').click()
        expect(page.locator("#market-board iframe")).to_have_count(1)
        assert "view="+view in page.locator("#market-board iframe").get_attribute("src")
    page.locator("#market-board summary").click()
    expect(page.locator("#market-board iframe")).to_have_count(0)
    page.locator("#monitor-search").fill("AAPL")
    assert not page.locator("#issuer-market iframe").count()
    page.locator("#monitor-body tr").first.get_by_text("Market",exact=True).click()
    expect(page.locator("#issuer-market .feed-grid iframe")).to_have_count(2)
    expect(page.locator("#owner-price").get_by_text("Show price",exact=True)).to_be_visible()
    assert all("NASDAQ%3AAAPL" in f.get_attribute("src") for f in page.locator("#issuer-market .feed-grid iframe").all())
    if online:
        for name in ("quote","news"):
            frame=page.frame_locator(".feed-"+name).frame_locator("iframe").first
            expect(frame.locator("body")).to_contain_text("Apple" if name=="quote" else " ",timeout=35000)
            if name=="quote":
                expect(frame.locator("body")).to_contain_text("Market cap",ignore_case=True,timeout=20000)
                expect(frame.locator("body")).to_contain_text(re.compile(r"\d+\.\d+"),timeout=20000)
            else:
                expect(frame.locator("a[href]").first).to_be_attached(timeout=20000)
    owner=page.locator("#owner-price")
    owner.get_by_text("Show price",exact=True).click()
    expect(owner.locator("output")).to_contain_text("TradingView")
    expect(page.locator("#issuer-market .feed-grid iframe")).to_have_count(2)
    assert page.evaluate("localStorage.getItem('yelsky.quote.device')") is None
    owner.get_by_text("Look up FIGIs").click()
    expect(owner.locator("a")).to_have_attribute("href","https://www.openfigi.com/search?query=AAPL")
    expect(owner).to_contain_text("SEC CIK")
    if not online:
        page.evaluate("localStorage.setItem('yelsky.quote.device','b'.repeat(64))")
        for status in (401,403):
            target="https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/"
            for path in ("quote/","identifiers/"):
                page.route(target+path+"**",lambda r:r.fulfill(status=status,headers={"Access-Control-Allow-Origin":"*"}),times=1)
            owner.get_by_text("Show price",exact=True).click()
            expect(owner.locator("output")).to_contain_text("TradingView")
            owner.get_by_text("Look up FIGIs").click()
            expect(owner).to_contain_text("FIGI unverified")
            expect(page.locator("#issuer-market iframe")).to_have_count(2)
            expect(owner).not_to_contain_text("approval")
        page.evaluate("localStorage.setItem('yelsky.quote.device','a'.repeat(64))")
        owner.get_by_text("Show price",exact=True).click()
        expect(owner.locator("output")).to_contain_text("last reported price")
        expect(owner.locator("output")).to_contain_text("$212.45")
        owner.get_by_text("Stop live price").click()
        expect(owner.locator("output")).to_be_empty()
        page.route("https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/identifiers/**",
                   lambda r:r.fulfill(json={"symbol":"AAPL","checked":int(time.time()*1000),
                               "candidates":[{"figi":"BBG000B9XRY4"},{"figi":"BBG000B9XRY5"}]},
                               headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization"}))
        owner.get_by_text("Look up FIGIs").click()
        expect(owner).to_contain_text("2 candidates · ambiguous")
        expect(owner).to_contain_text("BBG000B9XRY4")
        expect(owner).to_contain_text("Share class · Unavailable")
        def personal(route):
            assert "syntheticstreamtoken" not in route.request.url
            assert route.request.headers["x-finnhub-token"] == "syntheticstreamtoken"
            payload=({"c":204.15,"t":int(time.time())-3600} if "/quote?" in route.request.url
                     else {"marketCapitalization":15000,"ticker":"AAPL","currency":"USD"})
            route.fulfill(json=payload,headers={"Access-Control-Allow-Origin":"*"})
        page.route("https://finnhub.io/api/v1/**",personal)
        page.evaluate("""() => {
          window.WebSocket=class {
            constructor() { window.fixtureStream=this; setTimeout(()=>this.onopen(),5); }
            send(data) {this.subscribed=JSON.parse(data).symbol;}
            close() {this.closed=true;}
          };
        }""")
        page.locator("#personal-stream summary").click()
        page.locator("#personal-stream input").fill("syntheticstreamtoken")
        page.locator("#personal-stream").get_by_text("Connect live",exact=True).click()
        output=page.locator("#personal-stream output")
        expect(output).to_contain_text("waiting for AAPL")
        expect(page.locator("#personal-stream")).to_contain_text("Last quoted $204.15")
        expect(page.locator("#personal-stream")).to_contain_text("$15,000 million")
        assert page.evaluate("fixtureStream.subscribed==='AAPL'")
        page.evaluate("""fixtureStream.onmessage({data:JSON.stringify({type:'trade',data:[
          {p:5,t:Date.now()-90000,s:'AAPL'},{p:7,t:Date.now(),s:'MSFT'}]})})""")
        expect(output).to_contain_text("waiting")
        page.evaluate("""fixtureStream.onmessage({data:JSON.stringify({type:'trade',data:[
          {p:205,t:Date.now(),s:'AAPL'}]})})""")
        expect(output).to_contain_text("$205.00")
        assert not page.locator("#personal-stream input").input_value()
    page.evaluate("location.hash='desk'")
    page.locator("#monitor-search").fill("MSFT")
    if not online:
        assert page.evaluate("fixtureStream.closed")
    page.locator("#monitor-body button").first.click()
    expect(page.locator("#issuer-market iframe")).to_have_count(0)
    expect(page.locator("#issuer-market")).to_contain_text("MSFT")
    expect(page.locator("#issuer-market")).not_to_contain_text("BBG000B9XRY4")
    page.locator("#market-chart").click()
    expect(page.locator("#market-board iframe")).to_have_count(1)
    assert "%3AMSFT" in page.locator("#market-board iframe").get_attribute("src")
    print("Six market views and chart handoff passed")
    page.evaluate("location.hash='news'")
    page.locator("#market-news button").click()
    expect(page.locator("#market-news iframe")).to_have_count(1)
    page.locator("#market-news button").click()
    print("Opt-in current quote, news, exchange identity and issuer switch passed")


def tracking(page):
    page.evaluate("location.hash='atlas'")
    page.locator("#live-traffic summary").click()
    if not online:
        page.route("https://mobility.portal.geops.io/**",lambda r:r.fulfill(body="Transit map",content_type="text/html"))
    for kind in ("vessels","rail"):
        page.locator("#world-"+kind).click()
        frame=page.frame_locator("#live-traffic iframe")
        expect(page.locator("#live-traffic iframe")).to_be_visible()
        if online:
            if kind=="vessels":
                for attempt in range(3):
                    try:
                        expect(frame.frame_locator("iframe").first.locator("canvas").first).to_be_attached(timeout=16000)
                        break
                    except AssertionError:
                        if attempt==2:
                            raise
                        print("Retrying provider map after missing canvas",flush=True)
                        page.locator("#live-traffic").get_by_text("Reload map",exact=True).click()
            else:
                expect(frame.locator("canvas, .ol-viewport, .maplibregl-map").first).to_be_visible(timeout=45000)
        print(kind,"world map loaded")
    ports=page.locator("#ais-port")
    assert ports.locator("option").count()>1000
    # Focus the native select like a user before changing it. A prior map
    # iframe can still own keyboard focus after the zoom controls load.
    ports.focus()
    ports.select_option("1.2928,103.7221")
    expect(ports).to_have_value("1.2928,103.7221")
    page.locator("#ais-open-port").scroll_into_view_if_needed()
    page.locator("#ais-open-port").focus()
    page.locator("#ais-open-port").click()
    expect(page.locator("#live-traffic iframe")).to_have_attribute("src", HOST+"maritime?lat=1.2928&lon=103.7221")
    if online:
        frame=page.frame_locator("#live-traffic iframe").frame_locator("iframe").first
        expect(frame.locator("canvas").first).to_be_attached(timeout=30000)
        uri=page.frame_locator("#live-traffic iframe").locator("iframe").first.get_attribute("src")
        print("Singapore AIS frame", "1.2928" in uri and "103.7221" in uri,flush=True)
        assert "1.2928" in uri and "103.7221" in uri
    page.locator("#ais-mmsi").fill("000")
    page.locator("#ais-locate").click()
    expect(page.locator("#live-traffic")).to_contain_text("nine-digit")
    expect(page.locator("#live-traffic iframe")).to_have_count(0)
    if not online:
        page.locator("#track-vessels").click()
        page.locator("#live-traffic input[placeholder]").fill("test port")
        page.locator("#live-traffic").get_by_text("SYNTHETIC · MMSI 230123456").click()
        for text in ["Draught 6.8 m","0 kn","ETA 12-31 08:15 UTC","1 observed point"]:
            expect(page.locator("#live-traffic")).to_contain_text(text)
        page.locator("#live-traffic").get_by_text("Locate on world map").click()
        expect(page.locator("#live-traffic iframe")).to_have_attribute("src",HOST+"maritime?mmsi=230123456")
    if not online:
        # Simulate five minutes of provider backoff without real requests or a sleep.
        budget_requests = []
        def count_flights(req):
            if req.url.startswith(HOST+"flights"):
                budget_requests.append(req.url)
        page.on("request", count_flights)
        page.evaluate("() => { window.realFlightNow = Date.now; Date.now = () => window.realFlightNow() - 301000; }")
        page.route(HOST+"flights?**",lambda r:r.fulfill(status=503,headers={"Access-Control-Allow-Origin":"*",
            "Access-Control-Expose-Headers":"X-Feed-Status, Retry-After","Retry-After":"300","X-Feed-Status":"http-429"}),times=1)
        page.locator("#world-flights").press("Enter")
        expect(page.locator("#flight-map-alternative")).to_have_attribute("href","https://adsb.lol/?lat=40.6&lon=-73.8&zoom=7")
        expect(page.locator("#live-traffic")).to_contain_text("Try again after")
        expect(page.locator("#live-traffic svg")).to_have_count(0)
        page.locator("#track-flights").click()
        expect(page.locator("#flight-map-alternative")).to_have_attribute("href","https://adsb.lol/?lat=60&lon=25&zoom=7")
        page.locator("#live-traffic").get_by_text("Stop",exact=True).click()
        page.locator("#world-flights").click()
        expect(page.locator("#flight-map-alternative")).to_have_attribute("href","https://adsb.lol/?lat=40.6&lon=-73.8&zoom=7")
        assert len(budget_requests)==1, budget_requests
        page.remove_listener("request", count_flights)
        page.evaluate("() => { Date.now = window.realFlightNow; delete window.realFlightNow; }")
        print("Flight quota held across centers and Stop until Retry-After",flush=True)
    assert page.locator("#flight-center option").count()>800
    page.locator("#world-flights").focus()
    page.locator("#world-flights").press("Enter")
    expect(page.locator("#live-traffic svg circle, #flight-map-alternative").first).to_be_attached(timeout=30000)
    quota=page.locator("#flight-map-alternative").count()>0
    if quota:
        # Keep the full live-data gate. Defer the failure so an aircraft
        # outage cannot prevent ship and rail verification at either width.
        why=page.locator("#live-traffic [role=status]").inner_text()
        print(page.viewport_size["width"],why,flush=True)
        errors.append("Flight data unavailable: "+why)
        expect(page.locator("#flight-map-alternative")).to_have_attribute("href","https://adsb.lol/?lat=40.6&lon=-73.8&zoom=7")
        expect(page.locator("#live-traffic svg")).to_have_count(0)
    else:
        expect(page.locator("#live-traffic svg")).to_have_attribute("aria-label","Flights · ADS-B · 40.6, -73.8")
        print("New York area flights",page.locator("#live-traffic svg circle").count()-1)
    assert page.locator("#live-traffic iframe").count()==0
    for kind in ("flights","vessels","trains"):
        if kind=="flights" and quota:
            continue
        page.locator("#track-"+kind).click()
        expect(page.locator("#live-traffic svg circle").first).to_be_attached(timeout=30000)
        print(kind,page.locator("#live-traffic svg circle").count(),"mapped")
        if kind=="vessels" and online:
            page.locator("#live-traffic tbody button").first.click()
            expect(page.locator("#live-traffic")).to_contain_text("observed point")
            print("Vessel particulars available", "Particulars reported" in page.locator("#live-traffic").inner_text(),flush=True)
    page.locator("#live-traffic input[placeholder]").fill("ZZZZZZZZZ")
    expect(page.locator("#live-traffic svg")).to_have_count(0)
    page.locator("#live-traffic input[placeholder]").fill("")
    page.locator("#live-traffic").get_by_text("Stop",exact=True).click()
    expect(page.locator("#live-traffic svg")).to_have_count(0)


def check_ais_windows(browser):
    for width in (1280,1440,1920,2560,3440):
        page=browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        page.set_default_timeout(12000)
        calls, errors = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        now=int(time.time()*1000)
        def positions(route):
            calls.append(route.request.url)
            point=now-240000 if len(calls)==1 else now
            rows=[{"id":"MMSI 230123456","time":point,"lon":25,"lat":60},
                  {"id":"MMSI 230000002","time":now,"lon":24,"lat":65},
                  {"id":"MMSI 230000003","time":now,"lon":19,"lat":59},
                  {"id":"MMSI 230000004","time":now-300000,"lon":25,"lat":60},
                  {"id":"MMSI 230000005","time":now+5001,"lon":25,"lat":60}]
            route.fulfill(json={"kind":"vessels","rows":rows,"retrieved":now,
                                "interval":60},
                          headers={"Access-Control-Allow-Origin":"*"})
        page.route(HOST+"vessels",positions)
        page.clock.install()
        page.goto(URL+"#atlas")
        page.evaluate("instant => { Date.now = () => instant; }",now)
        panel=page.locator("#live-traffic")
        panel.locator("summary").first.click()
        window=panel.locator("#ais-window")
        expect(window).to_be_hidden()
        panel.locator("#track-vessels").click()
        expect(panel.locator("svg circle")).to_have_count(3)
        expect(panel.locator("[role=status]")).to_contain_text("refresh every 60s",timeout=10000)
        assert len(calls)==1
        with page.expect_response(HOST+"vessels"):
            page.clock.fast_forward(60000)
        panel.get_by_role("button",name="MMSI 230123456",exact=True).click()
        expect(panel).to_contain_text("2 observed points")
        panel.get_by_text("Observed positions · UTC",exact=True).click()
        expect(panel.locator("details tbody tr")).to_have_count(2)
        # The point at 60 N, 25 E is on an inclusive boundary shared by two windows.
        for label,identifiers in (("Gulf of Finland",["230123456"]),("Archipelago Sea",["230000003"]),
                                  ("Gulf of Bothnia",["230123456","230000002"])):
            window.select_option(label=label)
            expect(panel.locator("svg circle")).to_have_count(len(identifiers))
            expect(panel.locator("tbody button")).to_have_text(["MMSI "+i for i in identifiers])
            expect(panel.locator("[role=status]")).to_contain_text("latest shown")
            expect(panel.locator("details")).to_have_count(0)
        assert calls==[HOST+"vessels"]*2, calls
        page.evaluate("() => { const real=Date.now; Date.now=()=>real()+301000; }")
        window.select_option(index=0)
        expect(panel).to_contain_text("No recent positions")
        expect(panel.locator("svg circle")).to_have_count(0)
        panel.get_by_text("Stop",exact=True).click()
        expect(window).to_be_hidden()
        assert not errors,errors
        assert page.locator("html").evaluate("el=>el.scrollWidth<=innerWidth")
        page.close()
        print(width, "AIS windows, observed track, expiry and request count passed",flush=True)


with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=shutil.which("chromium"))
    pages=[]
    errors=[]
    for width in (1440,390):
        page=browser.new_page(viewport={"width":width,"height":900})
        pages.append(page)
        if not online:
            page.route(HOST+"**",fixture)
            page.route("https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/quote/**",
                       lambda r:r.fulfill(json={"symbol":"AAPL","price":212.45,"observed":int(time.time()*1000)-120000,
                                               "checked":int(time.time()*1000)},headers={"Access-Control-Allow-Origin":"*"}))
        page.on("dialog",lambda dialog:dialog.accept())
        page.on("pageerror",lambda error:errors.append(error.name))
        page.goto(URL,timeout=90000)
        page.locator("#monitor-body button").first.wait_for(timeout=150000)
    vault(*pages)
    automatic(*pages)
    for page in pages:
        market(page)
        tracking(page)
        assert page.locator("html").evaluate("el=>el.scrollWidth<=innerWidth")
    assert not errors,errors
    if not online and URL.startswith('http://127.0.0.1:'):
        check_ais_windows(browser)
        from browser_ntrs_citations import check_ntrs_citations
        check_ntrs_citations(browser, URL)
    browser.close()
