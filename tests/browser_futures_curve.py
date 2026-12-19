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
        requests = []
        page.on("request", lambda r: requests.append(r.url) if "identifiers/" in r.url else None)
        page.goto(url+"#identity")
        panel = page.locator("#derivative-contracts")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        one=dict(id="F1",month="2025-02",expiry="2025-02-20",listed="2024-01-01",known="2024-01-02T00:00:00Z",
                 kind="Future",series="Example",underlying="X",currency="USD",venue="TEST",multiplier=50,source="Synthetic")
        two=dict(one,id="F2",month="2025-03",expiry="2025-03-22")
        def session(day,hold,a,b):
            date="2025-01-0"+str(day)
            def price(key,value):
                return dict(id=key,value=value,known=date+"T17:00:00Z",source="Example")
            return dict(date=date,hold=hold,prices=[price("F1",a),price("F2",b)],cash=price("X",90))
        f=dict(authorized=True,rights="Synthetic",unit="unit",calendar="Fixture",complete=True,version="A",
               rule="Switch at close",known="2025-01-03T00:00:00Z",
               sessions=[session(6,"F1",100,115),session(7,"F2",110,120),session(8,"F2",119,126)])
        load(dict(contracts=[one,two],futures=f))
        expect(panel).to_contain_text("115.5")
        expect(panel).to_contain_text("Roll at close")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known by UTC").fill("2025-01-08T16:59")
        expect(panel).to_contain_text("Missing settlement")
        expect(panel).not_to_contain_text("115.5")
        load(dict(contracts=[one,two],futures=dict(f,authorized=False)))
        expect(panel).to_contain_text("verify private price rights")
        expect(panel).not_to_contain_text("Settlement return chain")
        panel.get_by_label("Type",exact=True).select_option("Put")
        expect(panel).to_contain_text("0 matching contracts")
        expect(panel).not_to_contain_text("verify private price rights")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
