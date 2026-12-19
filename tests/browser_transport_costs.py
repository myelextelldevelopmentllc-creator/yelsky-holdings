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
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        page.goto(url+"#atlas")
        panel = page.locator("#global-releases")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,aggregate=True,source="Synthetic",basis="Reported",edition="v1")
        row=dict(month="2025-01",published="2025-02-02",known="2025-02-03",citation="Test")
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        a=dict(row,carrier="Example",scope="Group",asm=100000,rpm=80000,passenger=60000,revenue=70000,cost=65000,fuel=20000,labor=30000)
        load(dict(p,mode="Airline costs",unit="USD",rows=[a]))
        expect(body).to_contain_text("0.75")
        expect(body).to_contain_text("15,000")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        b=dict(row,route="North",routeClass="Ocean",container="TEU",pricing="Spot",rate=125)
        load(dict(p,mode="Freight rates",unit="USD",rows=[b,dict(b,month="2024-12",rate=100)]))
        expect(body.locator("td").nth(8)).to_have_text("25")
        c=dict(row,route="Test",fromMode="Sea",toMode="Rail",tonnes=100,fromPct=80,toPct=10,requestPct=50,freeTonnes=20,fromCost=30,toCost=50)
        load(dict(p,mode="Mode shift",unit="USD",rows=[c]))
        expect(body).to_contain_text("400")
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear release",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
