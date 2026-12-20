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
        r=dict(a,platform="Sentinel-2",collection="Archive",variable="Optical",acquired="2025-01-01",resolutionM=10,
               access="Review required",doi=None,cloudPct=20)
        data=[dict(r,id=str(i)) for i in range(22)]
        data.append(dict(r,id="Photo",platform="Aerial",acquired="1975-01-01",cloudPct=None))
        load(dict(p,source="Image catalog",rows=data))
        expect(body.locator("tr")).to_have_count(20)
        panel.get_by_text("More observations",exact=True).click()
        expect(body).to_contain_text("1975-01-01")
        panel.get_by_label("Filter rows").fill("Aerial")
        expect(body.locator("tr")).to_have_count(1)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Filter rows").fill("Absent")
        expect(body).to_have_count(0)
        expect(status).to_contain_text("0 / 23")
        panel.get_by_label("Vintage through").fill("2023-01-01")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear extract",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
