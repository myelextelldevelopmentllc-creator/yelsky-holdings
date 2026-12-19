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
        a=dict(row,region="Region A",fleet="Tanker",commodity="Oil",operating=400,available=550,
               covered=500,eligibleDays=7,method="Model range",low=25,estimate=40,high=50)
        load(dict(p,mode="Fleet",unit="vessel-days",rows=[a]))
        expect(body).to_contain_text("Model range")
        expect(body).to_contain_text("72.727273")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(p,mode="Corridors",unit="tonnes",rows=[dict(a,origin="North",destination="South",observed=None)]))
        expect(body).to_contain_text("North")
        load(dict(p,mode="Liner",unit="index points",rows=[dict(row,scope="Port",origin="Example",partner="World",value=32)]))
        expect(body).to_contain_text("Example")
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear release",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
