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
        page.goto(url+"#atlas")
        panel=page.locator("#energy-assets")
        panel.locator("summary").first.click()
        meta=dict(start="2020-01-01",known="2020-03-01",end=None,source="Synthetic")
        a=dict(meta,id="A",kind="Refinery",name="Test plant",aliases=["North"],coordinates=[[10,10]])
        b=dict(a,id="B",name="Test line",kind="Pipeline",coordinates=[[179,15],[-179,16]])
        owner=dict(meta,id="R",asset="A",company="One",cik="0000000001",role="Owner")
        change=dict(owner,end="2025-01-01",known="2025-03-01")
        new=dict(owner,id="S",start=change["end"],known=change["known"],cik="0000000002",company="Two")
        packet=dict(assets=[a,b],links=[owner,change,new])
        panel.get_by_label("Energy assets JSON").set_input_files(
            dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        plant=panel.get_by_text("Test plant",exact=True)
        plant.click()
        expect(panel).to_contain_text("0000000002")
        expect(panel).to_contain_text("Shared name")
        marker=page.locator("#atlas-energy-selection")
        expect(marker.locator("circle")).to_have_count(1)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        page.locator("#atlas-through").fill("2025-02-28")
        expect(marker).to_have_count(0)
        expect(panel).not_to_contain_text("0000000002")
        plant.click()
        expect(panel).to_contain_text("0000000001")
        panel.get_by_text("Test line",exact=True).click()
        expect(marker.locator("line")).to_have_count(3)
        expect(panel).to_contain_text("No active sourced link")
        page.locator("#atlas-layer").select_option("Globe")
        expect(marker).to_have_count(0)
        page.locator("#atlas-layer").select_option("World")
        expect(marker.locator("line")).to_have_count(3)
        panel.get_by_label("Filter assets or CIK").fill("0000000001")
        expect(marker).to_have_count(0)
        expect(panel).not_to_contain_text("Test line")
        panel.get_by_text("Clear facilities").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
