"""Smoke-test external transit maps without copying any provider data."""
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

HOST="https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev/"
MAP="https://mobility.portal.geops.io/en/world.geops.transit"


def origin(url):
    return str(urlsplit(url).hostname or "unavailable")


def inspect(page):
    for frame in page.frames:
        if frame==page.main_frame and frame.url.startswith(HOST):
            continue
        try:
            print("Frame",origin(frame.url),frame.title()[:90],"canvases",frame.locator("canvas").count(),
                  "elements",frame.locator("*").count(),"map classes",frame.evaluate("""()=>
                    [...document.querySelectorAll('[class*=map]')].slice(0,7).map(el=>el.tagName+' '+el.classList[0])"""))
        except Exception as e:
            print("Frame",origin(frame.url),type(e).__name__)


def observe(page):
    seen=set()
    def record(msg):
        if msg not in seen and len(seen)<24:
            print(msg)
            seen.add(msg)
    page.on("response",lambda r:record(f"{origin(r.url)} {r.status}") if r.status>=400 or r.request.resource_type=="document" else None)
    page.on("requestfailed",lambda r:record(f"{origin(r.url)} {r.failure}") if r.resource_type=="document" else None)
    page.on("console",lambda m:record(m.text.split("?")[0][:145]) if any(term in m.text.lower() for term in
       ("frame-ancestors","x-frame-options","webgl","blocked by","sandbox","security policy")) else None)
    page.on("pageerror",lambda e:record(e.name+" "+e.message.split("?")[0][:100]))


with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page()
    observe(page)
    page.goto(HOST+"#atlas",wait_until="domcontentloaded",timeout=90000)
    page.locator("#live-traffic summary").click(timeout=90000)
    for kind in ("rail","vessels"):
        page.locator("#world-"+kind).click()
        page.wait_for_timeout(9500)
        inspect(page)
    page.close()
    direct=browser.new_page()
    observe(direct)
    direct.goto(MAP,wait_until="domcontentloaded")
    direct.wait_for_timeout(8500)
    inspect(direct)
    browser.close()

# Compare documented widget setups with ordinary third-party iframe rendering.
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page()
    observe(page)
    page.on("requestfailed",lambda r:print("Request failure",origin(r.url),r.resource_type,r.failure) if
            "stockscan" in r.url or "shiptracking" in r.url else None)
    page.on("console",lambda m:print("Provider warning",m.text.split("?")[0][:120]) if m.type=="error" else None)
    page.on("response",lambda r:print("Document",urlsplit(r.url).netloc,urlsplit(r.url).path[:50],r.status)
            if r.request.resource_type=="document" or "stockscan" in r.url else None)
    base="https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev/"
    samples=[
        ("geops",f'<iframe src="{MAP}" width="1000" height="680"></iframe>'),
        ("geops origin",f'<iframe src="{MAP}" referrerpolicy="origin" width="1000" height="680"></iframe>'),
        ("AIS","<div style='width:1000px;height:680px'><script id='myshiptrackingscript' src='https://www.myshiptracking.com/js/widgetApi.js' async defer></script></div>"),
        ("AIS frame",'<iframe src="https://www.myshiptracking.com/?embed=true" width="1000" height="680"></iframe>'),
        ("StockScan",'<script async src="https://widget.stockscan.io/widget.js"></script><div class="stockscan-widget" data-type="price-block" data-symbols="MSFT" data-theme="dark" style="width:150px"></div>')
    ]
    for name,sample in samples:
        print("Checking",name)
        page.route(base+"widget-test",lambda r:r.fulfill(content_type="text/html",body="<!doctype html><body>"+sample),times=1)
        page.goto(base+"widget-test",wait_until="domcontentloaded")
        page.wait_for_timeout(6000)
        inspect(page)
        if name=="StockScan":
            print("Numeric quote displayed",page.locator(".stockscan-widget").evaluate("el=>/[0-9]/.test(el.innerText)"))
    browser.close()
