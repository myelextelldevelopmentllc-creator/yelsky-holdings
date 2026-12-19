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
        f=dict(row,transport="Aviation",region="Region",fuel="Jet",boundary="Operations",activity=1000000,
               low=1000,estimate=1100,high=1200,kgCO2ePerKg=3,factorSource="Test",factorPublished="2024-12-01",
               assumption="Fixed factor",interval="Scenario")
        load(dict(p,mode="Transport fuel",unit="passenger-km",rows=[f]))
        expect(body).to_contain_text("3.3")
        expect(body).to_contain_text("Scenario")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(p,mode="Transport fuel",unit="tonne-km",rows=[dict(f,transport="Shipping",fuel="Marine gas oil")]))
        expect(body).to_contain_text("Shipping")
        load(dict(p,mode="Transport fuel",unit="tonne-km",rows=[dict(f,high=10)]))
        expect(status).to_contain_text("bounds")
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear release",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
