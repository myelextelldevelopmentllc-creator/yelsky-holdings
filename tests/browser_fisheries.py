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
        a=dict(row,jurisdiction="Example",zone="North",zoneVersion="2024",flag="B",gear="Trawl",coarse=True,
               protected=True,areaKm2=400,method="Model",low=60,estimate=80,high=100,authority="Agency",authorizations=7)
        load(dict(p,mode="Fishing effort",unit="hours",rows=[a,dict(a,gear="Line")]))
        expect(body.locator("td").nth(9)).to_have_text("50")
        expect(body.locator("td").nth(10)).to_have_text("0.2")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        b=dict(row,year="2024",country="USA",species="Group",series="Landings",weight="Landed",
               suppressed=True,tonnes=None,currency="USD",value=None)
        load(dict(p,mode="Seafood",unit="tonnes",rows=[b]))
        expect(body).to_contain_text("Suppressed")
        load(dict(p,mode="Seafood",unit="tonnes",rows=[dict(b,series="Capture",weight="Live",suppressed=False,tonnes=15200)]))
        expect(body).to_contain_text("15,200")
        c=dict(row,issuer="X",region="R",species="G",disclosed="2025-02-01",disclosure="Filing",
               regionTonnes=30,issuerTonnes=40,production=120,productionBasis="Live")
        load(dict(p,mode="Sourcing",unit="tonnes",rows=[c]))
        expect(body).to_contain_text("75")
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear release",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
