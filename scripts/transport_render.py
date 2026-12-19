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
