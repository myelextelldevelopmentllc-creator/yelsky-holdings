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
        x=dict(a,model="Model",scenario="Example",kind="Scenario",issued="2025-02-01",valid="2030-05-01",member="A",skill=None,
               calibration="Test",value=10)
        y=dict(x,id="B",member="B",value=30)
        load(dict(p,source="Climate ensemble",skillMetric="Score",rows=[x,y]))
        expect(body.locator("td").nth(9)).to_have_text("20")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        s=dict(a,issuer="Example",filing="Report",date="2025-01-01",disclosed="2025-02-01",energy=100,tariff=10,currency="USD",perDegree=-5)
        load(dict(p,source="Energy sensitivity",unit="MWh",temperatureChange=2,priceChangePct=10,rows=[s]))
        expect(body.locator("td").nth(7)).to_have_text("-10")
        panel.get_by_label("Vintage through").fill("2023-01-01")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear extract",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
