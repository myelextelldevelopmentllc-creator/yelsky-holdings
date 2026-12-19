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
        a=dict(row,origin="North",destination="South",carrier="Example",flights=100,cargoFlights=20,seats=15200,asm=4200000,rpm=3150000)
        load(dict(p,mode="Air routes",unit="miles",rows=[a,dict(a,destination="West")]))
        expect(body.locator("tr")).to_have_count(2)
        expect(body).to_contain_text("5,000")
        expect(body.locator("td").nth(10)).to_have_text("75")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        o=dict(row,airport="North",carrier="Example",scheduled=100,cancelled=5,diverted=5,late=18,weather=9,carrierDelay=7,other=2)
        load(dict(p,mode="Air operations",unit="flights",rows=[o]))
        expect(body.locator("td").nth(7)).to_have_text("80")
        load(dict(p,mode="Visitors",unit="visits",rows=[dict(row,region="Coast",origin="Inland",visits=100,overnight=60,nights=150)]))
        expect(body).to_contain_text("2.5")
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear release",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
