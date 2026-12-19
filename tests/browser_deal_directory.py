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
        page.goto(url+"#models")
        page.get_by_role("button", name="Open model", exact=True).first.click()
        page.get_by_role("tab", name="Three-statement model").click()
        import json
        panel = page.locator("#deal-directory")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        r=dict(id="A1",version="v1",replaces=None,type="Acquisition",issuer="TEST",name="Example",source="Synthetic notice",
               currency="USD",status="Completed",event="2025-01-01",filed="2025-01-02",known="2025-01-03",
               parties=[dict(id="B1",name="Sample bank",role="Lead",source="Synthetic schedule")],
               target="Target",financialDate="2024-12-31",basis="LTM",ev=1200000,ebitda=100000)
        load([r,dict(r,version="v2",replaces="v1",ev=1250000,known="2025-02-01",filed="2025-01-31")])
        expect(panel).to_contain_text("12.5×")
        expect(panel).to_contain_text("Sample bank")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2025-01-03")
        expect(panel).to_contain_text("12×")
        expect(panel).not_to_contain_text("v2")
        panel.get_by_label("Issuer or party").fill("unmatched")
        expect(panel).to_contain_text("0 matching")
        load([r,r])
        expect(panel).to_contain_text("duplicate")
        expect(panel).not_to_contain_text("Sample bank")
        panel.get_by_text("Clear transactions").click()
        expect(panel).not_to_contain_text("duplicate")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
