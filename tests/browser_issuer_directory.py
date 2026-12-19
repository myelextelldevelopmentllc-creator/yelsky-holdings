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
        page.goto(url+"#universe")
        panel = page.locator("#operating-screens")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,publicOrganizations=True,through="2025-03-01")
        a=dict(id="A",filed="2025-02-02",known="2025-02-03",source="Synthetic",issuer="Company",date="2024-12-31")
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        r=dict(a,subject="Other",jurisdiction="Test",scope="Group",status="Reported",end=None)
        roles=["Competitor","Acquisition","Brand owner","Manufacturer","Distributor","Physical asset"]
        load(dict(p,view="Issuer roles",rows=[dict(r,id=str(i),role=k) for i,k in enumerate(roles)]))
        expect(body.locator("tr")).to_have_count(6)
        expect(panel.get_by_label("Operating model")).to_be_hidden()
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        bond=dict(a,instrument="Note",principal=100,currency="USD",couponPct=4,maturity="2030-01-01",rating="Example",
                  agency="Sample",action="Assigned",ratingDate=a["date"])
        load(dict(p,view="Bonds",rows=[bond]))
        expect(body).to_contain_text("Assigned")
        m=dict(a,metric="Water",unit="m³",scope="Group",method="A",value=100)
        load(dict(p,view="Sustainability",rows=[m,dict(m,id="Other",date="2023-12-31",value=90)]))
        expect(body.locator("td").nth(8)).to_have_text("10")
        panel.get_by_text("Clear companies",exact=True).click()
        expect(body).to_have_count(0)
        expect(panel.get_by_label("Operating model")).to_be_visible()
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
