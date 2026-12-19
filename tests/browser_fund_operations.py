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
        panel = page.locator("#fund-disclosures")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        a=dict(public=True,authority="SEC N-PORT",fund="F",series="S",shareClass="A",source="Synthetic",name="Example",
               period="2025-01-31",filed="2025-02-01",released="2025-02-02",known="2025-02-03",accession="A",currency="USD",
               holdings=None,fees=None,risks=None,strategy="Synthetic",liquidity=None,leverage=None)
        f=dict(scope="Class",basis="Example",netAssets=1000,shares=100,subscriptions=None,redemptions=None,
               comparable=False,returnPct=None,**{"from":None})
        b=dict(a,period="2025-02-28",filed="2025-03-01",released="2025-03-02",known="2025-03-03",accession="B",
               flows=dict(f,netAssets=1200,subscriptions=180,redemptions=10,returnPct=4,comparable=True,**{"from":a["period"]}))
        load([dict(a,flows=f),b])
        expect(panel).to_contain_text("Estimated flow")
        expect(panel.locator("td",has_text="160")).to_have_count(1)
        expect(panel.locator("td",has_text="170")).to_have_count(1)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load([dict(a,authority="SEC N-MFP",category="Prime",assets=1000,wamDays=10,walDays=20)])
        expect(panel).to_contain_text("WAM days")
        expect(panel).not_to_contain_text("Estimated flow")
        load([dict(a,authority="SEC N-CEN",structure="Trust",
                   providers=[dict(name="Example",role="Custodian",source="Synthetic")])])
        expect(panel).to_contain_text("Custodian")
        panel.get_by_label("Known through").fill("2025-02-02")
        expect(panel).not_to_contain_text("Custodian")
        panel.get_by_text("Clear fund file").click()
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
