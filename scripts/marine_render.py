"""Run independent checks of provider handoffs even during flight feed downtime."""
import re
from playwright.sync_api import sync_playwright, expect

HOST = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/maritime"

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for query, values in [("?lat=1.2928&lon=103.7221",("1.2928","103.7221")),("?mmsi=230123456",("230123456",))]:
        page=browser.new_page(viewport={"width":390,"height":900})
        page.goto(HOST+query,wait_until="domcontentloaded")
        frame=page.locator("iframe").first
        expect(frame).to_be_visible(timeout=20000)
        url=frame.get_attribute("src")
        print("Map configuration",[(n,n in url) for n in values],re.findall(r"[?&]([a-zA-Z_]+)=",url),flush=True)
        assert all(n in url for n in values)
        expect(page.frame_locator("iframe").first.locator("canvas").first).to_be_attached(timeout=25000)
        print("Rendered map",query,flush=True)
        page.close()
    browser.close()
