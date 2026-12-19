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

        p=dict(mode="Storage",market="Test",source="Synthetic",basis="Interval mean",unit="MW",location="A",
               start="2025-01-01T00:00Z",end="2025-01-01T01:00Z",minutes=30)
        a=dict(at=p["start"],published="2025-01-02",known="2025-01-03",citation="Fixture",version="a",
               chargeMW=30,dischargeMW=0,energyMWh=70,availableMW=10)
        b=dict(a,at="2025-01-01T00:30Z",chargeMW=0,dischargeMW=10)
        load(dict(p,rows=[a,b]))
        expect(panel).to_contain_text("Net export MWh -10")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(p,mode="Exchange",to="B",rows=[dict(a,to="B",scheduledMW=10,physicalMW=-4,**{"from":"A"})]))
        expect(panel).to_contain_text("Positive A → B")
        expect(panel).to_contain_text("withheld")
        load(dict(p,mode="Reserves",unit="USD/MW-h",product="Up",
                  rows=[dict(a,product="Up",requiredMW=10,awardedMW=8,price=4)]))
        expect(panel).to_contain_text("Capacity price")
        page.locator("#atlas-through").fill("2025-01-02")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear release").click()
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
