"""Exercise marine and registry controls independently of aircraft and market widgets."""
import os
from playwright.sync_api import sync_playwright, expect

site=os.environ["SITE"]
if site not in ("yelsky-graphite","yelsky-holdings-research"):
    raise ValueError("Unknown site")
origin="https://"+site+".myel-extelldevelopmentllc.workers.dev/"
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in (1440,390):
        page=browser.new_page(viewport={"width":width,"height":900})
        errors=[]
        page.on("pageerror",lambda error:errors.append(error.name))
        page.goto(origin+"#atlas",wait_until="domcontentloaded",timeout=120000)
        page.locator("#live-traffic summary").click(timeout=140000)
        panel=page.locator("#live-traffic")
        print(width,"ports",panel.locator("#ais-port option").count()-1,flush=True)
        assert panel.locator("#ais-port option").count()>1000
        panel.locator("#track-vessels").click()
        expect(panel.locator("svg circle").first).to_be_attached(timeout=30000)
        print(width,"recent positions",panel.locator("svg circle").count(),flush=True)
        item=panel.locator("tbody button").filter(has_text=" · MMSI ").first
        expect(item).to_be_visible(timeout=12000)
        item.click()
        expect(panel).to_contain_text("Particulars reported")
        expect(panel).to_contain_text("observed point")
        panel.get_by_text("Locate on world map",exact=True).click()
        expect(panel.locator("iframe")).to_be_attached()
        assert "?mmsi=" in panel.locator("iframe").get_attribute("src")
        panel.locator("#world-rail").click()
        expect(panel.frame_locator("iframe").locator("canvas, .ol-viewport, .maplibregl-map").first).to_be_visible(timeout=45000)
        page.evaluate("""() => {
          window.actions=[];
          for(const type of ["mousedown","mouseup","pointerdown","pointerup","click","focusin","focusout","change","scroll"])
            document.addEventListener(type,e=>window.actions.push([type,e.target.id||e.target.nodeName,Math.round(document.getElementById("ais-open-port").getBoundingClientRect().top)]),true)
        }""")
        panel.locator("#ais-port").select_option("1.2928,103.7221")
        panel.locator("#ais-open-port").click()
        print(width,"first port click",page.evaluate("window.actions.slice(-14)"),panel.locator("iframe").get_attribute("title"),flush=True)
        if panel.locator("iframe").get_attribute("title")=="geOps":
            panel.locator("#ais-open-port").focus()
            panel.locator("#ais-open-port").click()
            print(width,"focused port click",page.evaluate("window.actions.slice(-10)"),panel.locator("iframe").get_attribute("title"),flush=True)
        expect(panel.locator("iframe")).to_have_attribute("src","https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/maritime?lat=1.2928&lon=103.7221")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        # Keep the independent live aircraft test. Here also verify outage behavior.
        panel.locator("#world-flights").press("Enter")
        expect(panel.locator("#flight-map-alternative, svg circle").first).to_be_attached(timeout=30000)
        if panel.locator("#flight-map-alternative").count():
            print(width,panel.locator("[role=status]").inner_text(),flush=True)
            expect(panel.locator("#flight-map-alternative")).to_have_attribute("href","https://adsb.lol/?lat=40.6&lon=-73.8&zoom=7")
            expect(panel.locator("svg")).to_have_count(0)
        else:
            print(width,"New York area aircraft",panel.locator("svg circle").count()-1,flush=True)
        page.evaluate("location.hash='identity'")
        expect(panel.locator("iframe")).to_have_count(0)
        page.locator("#uk-query").fill("Tesco")
        page.locator("#uk-query").press("Enter")
        expect(page.locator("#uk-register")).to_contain_text("Enroll this browser")
        page.evaluate("location.hash='storage'")
        expect(page.locator("#uk-query")).to_have_value("")
        assert not errors,errors
        print(width,"vessel particulars, in-tab history, MMSI, port, owner guard and clearing passed",flush=True)
        page.close()
    browser.close()
