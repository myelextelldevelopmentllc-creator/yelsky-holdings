"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440, 320, 390):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        page.goto(url+"#desk", wait_until="domcontentloaded", timeout=30000)
        panel = page.locator("#market-activity")
        expect(panel.locator("summary").first).to_be_visible(timeout=60000)
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,universe="Test",method="Synthetic")
        a=dict(id="A",published="2025-02-02",known="2025-02-03",source="Example",start="2025-01-01",end="2025-01-31")
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        v=dict(a,venue="Exchange",market="Spot",coverage="Test",asset="Token",reportedUSD=150,adjustedUSD=120)
        load(dict(p,digital="Venues",rows=[v,dict(v,id="B",venue="Other",adjustedUSD=40)]))
        expect(body).to_contain_text("6,250")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        x=dict(a,chain="X",protocol="P",deduplicated=True,tvlUSD=500,liquidUSD=100,feesUSD=45,revenueUSD=15,distributedUSD=5)
        load(dict(p,digital="Protocol",rows=[x]))
        expect(body.locator("td").nth(7)).to_have_text("15")
        pool=dict(a,chain="X",pool="A",base="Token",quote="USD",baseReserve=20,quoteReserve=40,tvlUSD=None,basis="Trades",ohlc=[1,3,1,2])
        load(dict(p,digital="Pools",rows=[pool]))
        expect(body.locator("td").nth(12)).to_have_text("2")
        panel.locator('input[type=date]').fill("2025-02-02")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear activity",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
