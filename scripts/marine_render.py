"""Run independent checks of provider handoffs even during flight feed downtime."""
import re
from playwright.sync_api import sync_playwright, expect

HOST = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/maritime"

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    failed=[]
    for query, values in [("",()),("?world",("20","10")),("?lat=1.2928&lon=103.7221",("1.2928","103.7221")),("?mmsi=230123456",("230123456",))]:
        page=browser.new_page(viewport={"width":390,"height":900})
        page.on("response",lambda r: print("Map HTTP",r.status,flush=True) if r.request.resource_type=="document" else None)
        try:
            if query=="?world":
                def render(route):
                    response=route.fetch()
                    body=response.text().replace('></script><script id="myshiptrackingscript"', '>var mst_lat=20,mst_lng=10,mst_zoom=2;</script><script id="myshiptrackingscript"')
                    route.fulfill(response=response,body=body)
                page.route(HOST,render)
                page.goto(HOST,wait_until="domcontentloaded")
            else:
                page.goto(HOST+query,wait_until="domcontentloaded")
            frame=page.locator("iframe").first
            expect(frame).to_be_visible(timeout=20000)
            url=frame.get_attribute("src")
            print("Map configuration",[(n,n in url) for n in values],re.findall(r"[?&]([a-zA-Z_]+)=",url),flush=True)
            assert all(n in url for n in values)
            expect(page.frame_locator("iframe").first.locator("canvas").first).to_be_attached(timeout=13000)
            print("Rendered map",query,flush=True)
        except Exception as exc:
            print("Map failure",query,type(exc).__name__,flush=True)
            failed.append(query)
        page.close()
    browser.close()
    if failed:
        raise SystemExit("Check failed map configurations")
