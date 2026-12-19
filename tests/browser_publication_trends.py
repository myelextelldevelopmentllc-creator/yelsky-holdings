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
        v=dict(a,date="2025-02-01",region="Global",language="EN",topic="Transport",population="Archive",hits=300,total=1000)
        w=dict(v,id="B",date="2025-02-08",hits=430)
        load(dict(p,mode="News trends",rows=[v,w]))
        expect(body.locator("tr")).to_have_count(2)
        expect(body.locator("td").nth(9)).to_have_text("13")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(p,mode="Web attention",rows=[v]))
        expect(status).to_contain_text("Web attention")
        r=dict(a,issuer="Issuer A",topic="Update",original="Notice",kind="Issuer",distributor="Direct")
        load(dict(p,mode="Releases",rows=[r,dict(r,id="B",kind="Syndicated",distributor="Wire")]))
        expect(body).to_contain_text("Wire")
        expect(body.locator("tr")).to_have_count(1)
        panel.get_by_label("Known through").fill("2025-03-02")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear records",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
