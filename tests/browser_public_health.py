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
        page.goto(url+"#news")
        panel = page.locator("#publication-review")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,publicOnly=True,publisher="Synthetic")
        a=dict(id="A",issued="2025-03-01",known="2025-03-03",source="Synthetic",version=1)
        edit=dict(version=2,issued="2025-04-01",known="2025-04-02")
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        v=dict(a,kind="Device",product="Group",month="2025-01",eventClass="Public category",aggregate=True,
               submitted=500,duplicates=100,suppressed=False)
        load(dict(p,mode="Signals",rows=[v,dict(v,**edit,submitted=800,duplicates=150)]))
        expect(body.locator("td").nth(7)).to_have_text("650")
        expect(body.locator("td").nth(8)).to_have_text("250")
        expect(status).to_contain_text("causality")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(p,mode="Signals",rows=[dict(v,kind="Drug",suppressed=True,submitted=None,duplicates=None)]))
        expect(body).to_contain_text("Suppressed")
        study=dict(a,organization="Group",product="Example",authority="Agency",status="Published",date="2025-02-01")
        load(dict(p,mode="Trials",rows=[dict(study,phase="Registered stage")]))
        expect(body).to_contain_text("Registered stage")
        load(dict(p,mode="Approvals",rows=[dict(study,pathway="Regulatory review")]))
        expect(body).to_contain_text("Regulatory review")
        panel.get_by_label("Known through").fill("2025-03-02")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear records",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
