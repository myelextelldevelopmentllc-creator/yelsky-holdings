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
    for width in (1440, 1280, 1920, 2560, 3440, 320, 390):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        page.goto(url+"#desk", wait_until="domcontentloaded", timeout=30000)
        panel = page.locator("#market-activity")
        expect(panel.locator("summary").first).to_be_visible(timeout=60000)
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,universe="Test",method="Synthetic")
        a=dict(id="A",published="2025-02-02",known="2025-02-03",source="Example",start="2025-01-01",end="2025-01-31")
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        x=dict(a,asset="Test token",contract="A",chain="X",kind="Native",circulating=300,minted=35,burned=10)
        y=dict(x,contract="B",id="B",chain="Y",kind="Bridged",minted=None,burned=None)
        load(dict(p,digital="Supply",rows=[x,y]))
        expect(body.locator("tr")).to_have_count(2)
        expect(body.locator("td").nth(10)).to_have_text("300")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        d=dict(x,total=500,maximum=1000,priceUSD=2,unlock="2026-01-01",units=50,terms="Example")
        load(dict(p,digital="Dilution",rows=[d]))
        expect(body).to_contain_text("2,000")
        m=dict(a,asset="Token",wrapped=False,capUSD=400)
        load(dict(p,digital="Markets",rows=[m,dict(m,id="B",asset="Other")]))
        expect(body).to_contain_text("5,000")
        panel.locator('input[type=date]').fill("2025-02-02")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear activity",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
