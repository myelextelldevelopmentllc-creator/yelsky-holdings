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
        page.goto(url+"#desk")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click()
        panel = page.locator("#macro-evidence > details").filter(has=page.get_by_label("Published extract JSON"))
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,product="Synthetic",edition="v1",method="Example",unit="index")
        a=dict(id="A",region="Region",release="2025-02-02",vintage="2025-02-03",citation="Test")
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        x=dict(a,start="2025-01-15T01:00Z",minutes=30,fuel="Wind",meanMW=100,factor=10,factorBasis="Test")
        y=dict(x,id="B",fuel="Imports",meanMW=50,factor=100)
        load(dict(p,source="Power mix",unit="MW",fuels=["Wind","Imports"],rows=[x,y]))
        expect(body.locator("td").nth(8)).to_have_text("40")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        c=dict(a,date="2025-01-01",kind="Solar",gw=1,observedMWh=None,weatherModel="Example",resolutionKm=25,hours=24,factorPct=30)
        load(dict(p,source="Capacity",unit="GW",rows=[c]))
        expect(body).to_contain_text("7,200")
        panel.get_by_label("Vintage through").fill("2023-01-01")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear extract",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
