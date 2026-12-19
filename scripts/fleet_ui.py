"""Check the isolated public map wrapper with fixtures or real embedded maps."""
import json
import os
import shutil
import subprocess
from playwright.sync_api import sync_playwright, expect

HOST="https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/maritime"
online=os.getenv("FLEET_LIVE")=="1"
if not online:
    code="""import {maritimeMap} from './cloudflare/connected.mjs';
    const r=maritimeMap(new URL('https://fixture.test/maritime'));
    console.log(JSON.stringify([await r.text(),Object.fromEntries(r.headers)]));"""
    html,headers=json.loads(subprocess.check_output(["node","--input-type=module","-e",code]))

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (390,1440):
        page=browser.new_page(viewport={"width":width,"height":850})
        if not online:
            page.route(HOST,lambda r:r.fulfill(body=html,headers=headers))
            page.route("https://www.myshiptracking.com/**",lambda r:r.fulfill(body="",content_type="text/javascript"))
            page.route("https://getshyppy.com/**",lambda r:r.fulfill(body="<p>Fixture</p>",content_type="text/html"))
        page.goto(HOST,wait_until="domcontentloaded")
        page.locator("#fleet").click()
        page.locator("#ids").fill("invalid")
        page.get_by_text("Show fleet",exact=True).click()
        expect(page.locator("#notice")).to_contain_text("Check the list")
        expect(page.locator("#result iframe")).to_have_count(0)
        page.locator("#ids").fill("9332999,230123456")
        page.get_by_text("Show fleet",exact=True).click()
        expect(page.locator("#result iframe")).to_have_attribute("src","https://getshyppy.com/widget/fleet?imo=9332999&mmsi=230123456")
        if online:
            layer=page.frame_locator("#result iframe")
            expect(layer.locator("canvas,.leaflet-container,.maplibregl-map,svg").first).to_be_attached(timeout=25000)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#ids").fill("9246554")
        expect(page.locator("#result iframe")).to_have_count(0)
        page.locator("#world").click()
        expect(page.locator("#ships")).to_be_hidden()
        if online:
            expect(page.frame_locator("iframe").first.locator("canvas").first).to_be_attached(timeout=20000)
        print(width,"fleet handoff, clearing, and world selection passed",flush=True)
        page.close()
    browser.close()
