"""Test the optional fleet provider through the actual production sandbox."""
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlsplit
with sync_playwright() as p:
    browser=p.chromium.launch()
    for w in (390,1440):
        page=browser.new_page(viewport={"width":w,"height":900})
        def response(r):
            if r.request.resource_type=="document":
                print(w,"Document",urlsplit(r.url).hostname,r.status,flush=True)
        page.on("response",response)
        page.goto("https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/#atlas",wait_until="domcontentloaded",timeout=120000)
        page.locator("#live-traffic summary").click(timeout=150000)
        page.locator("#world-vessels").click()
        wrapper=page.frame_locator("#live-traffic iframe")
        expect(wrapper.locator("#fleet")).to_be_visible(timeout=15000)
        try:
            expect(wrapper.frame_locator("iframe").first.locator("canvas").first).to_be_attached(timeout=13000)
            print(w,"Primary loaded",flush=True)
        except AssertionError:
            print(w,"Primary unavailable",flush=True)
        wrapper.locator("#fleet").click()
        wrapper.locator("#ids").fill("9332999,9246554")
        wrapper.get_by_text("Show fleet",exact=True).click()
        alternate=wrapper.frame_locator("#result iframe")
        expect(alternate.locator("canvas, .leaflet-container, .maplibregl-map, svg").first).to_be_attached(timeout=30000)
        print(w,"Fleet rendered",alternate.locator("canvas,.leaflet-container,.maplibregl-map,svg").count(),flush=True)
        wrapper.locator("#world").click()
        expect(wrapper.locator("#result iframe")).to_have_count(0)
        page.locator("#world-rail").click()
        expect(page.frame_locator("#live-traffic iframe").locator("canvas,.ol-viewport,.maplibregl-map").first).to_be_visible(timeout=45000)
        ports=page.locator("#ais-port")
        ports.focus()
        ports.select_option("1.2928,103.7221")
        page.locator("#ais-open-port").focus()
        page.locator("#ais-open-port").click()
        expect(page.locator("#live-traffic iframe")).to_have_attribute("src","https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/maritime?lat=1.2928&lon=103.7221")
        print(w,"Rail to Singapore passed",flush=True)
        page.close()
    browser.close()
