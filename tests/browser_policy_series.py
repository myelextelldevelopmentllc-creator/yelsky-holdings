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
        page.goto(url+"#identity")
        panel = page.locator("#trade-exposure")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,edition="v1",method="Synthetic",unit="USD million")
        a=dict(id="A",published="2025-02-02",known="2025-02-03",source="Test",year=2024)
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        t=dict(a,origin="A",destination="B",hs="010001",customsValue=100,start="2025-01-01",end=None,ratePct=5)
        load(dict(p,mode="Tariffs",rows=[t],shockRatePct=20,volumeChangePct=-10,passThroughPct=50))
        expect(body.locator("td").nth(8)).to_have_text("6.5")
        panel.get_by_label("Pass through %").fill("100")
        expect(body.locator("td").nth(8)).to_have_text("13")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load(dict(p,mode="Policy",unit="points",rows=[dict(a,area="A",series="Governance",month="2025-01",value=60)]))
        expect(body).to_contain_text("Governance")
        load(dict(p,mode="Sanctions notices",unit="notice",rows=[dict(t,authority="Example",program="Notice",jurisdiction="X",status="Published")]))
        expect(body).to_contain_text("Within dates")
        panel.get_by_label("Through").fill("2025-02-01")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear trade",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
