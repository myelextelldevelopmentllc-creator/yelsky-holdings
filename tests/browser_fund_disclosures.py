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
        panel=page.locator("#fund-disclosures")
        panel.locator("summary").first.click()
        holding=dict(public=True,instrument="Example swap",type="Swap",marketValue=-150,notional=9000,exposure=None,source="Test table")
        r=dict(public=True,authority="SEC N-PORT",fund="F1",series="Series A",name="Synthetic fund",shareClass="A",
               accession="Fixture 1",currency="USD",period="2025-01-31",filed="2025-02-15",released="2025-03-31",
               known="2025-04-01",source="Synthetic",strategy="Illustrative",fees=None,risks="Sample only",
               liquidity=None,leverage=None,holdings=[dict(holding,id=str(i)) for i in range(16)])
        a=dict(r,accession="Fixture 2",holdings=None,filed="2025-04-05",released="2025-04-08",known="2025-04-08")
        def load(rows):
            panel.get_by_label("Public fund JSON").set_input_files(
                dict(name="fund.json",mimeType="application/json",buffer=json.dumps(rows).encode()))
        load([r,a])
        expect(panel).to_contain_text("Holdings unavailable")
        panel.get_by_label("Earlier reports").check()
        expect(panel).to_contain_text("2 matching")
        panel.get_by_label("Matching filing").select_option(index=1)
        panel.get_by_text("More holdings").click()
        expect(panel.locator("table").last.locator("tbody tr")).to_have_count(1)
        expect(panel.locator("table").last.locator("tbody td").nth(5)).to_have_text("—")
        cutoff=panel.get_by_label("Known through")
        cutoff.fill("2025-03-31")
        expect(panel.locator("table")).to_have_count(0)
        cutoff.fill("2025-04-01")
        expect(panel).to_contain_text("9,000")
        panel.get_by_label("Fund, code or series").fill("No match")
        expect(panel.locator("table")).to_have_count(0)
        load([dict(r,holdings=[dict(holding,id="SWP1")])])
        expect(panel).to_contain_text("Example swap")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        load([dict(r,public=False)])
        expect(panel).to_contain_text("Only publicly released")
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
