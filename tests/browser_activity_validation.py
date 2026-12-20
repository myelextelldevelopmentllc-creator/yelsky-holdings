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
        spec=dict(p,source="Activity validation",driver="Weather",region="Region",outputUnit="points",
                  baseline="Seasonal",trainThrough="2025-01-31",minimumCoverage=80)
        rows=[dict(a,id=m,month=m,inputKnown="2025-03-01" if i==3 else "2024-09-01",
                   release="2025-03-02" if i==3 else "2024-10-01",vintage="2025-03-03" if i==3 else "2024-10-02",
                   normalKnown="2023-12-31",coveragePct=90,normal=10,value=10+i,output=108 if i==3 else 100+i*2,masked=True)
              for i,m in enumerate(["2024-01","2024-02","2024-03","2025-02"])]
        load(dict(spec,rows=rows))
        expect(body.locator("td").nth(9)).to_have_text("102")
        expect(status).to_contain_text("Held-out MAE 2")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(spec,driver="Night lights",rows=rows))
        expect(body.locator("td").nth(3)).to_have_text("30")
        panel.get_by_label("Vintage through").fill("2025-03-02")
        expect(status).to_contain_text("held-out")
        panel.get_by_label("Vintage through").fill("2023-01-01")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear extract",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
