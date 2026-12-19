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
        expect(page.locator("#global-releases")).to_have_count(1)
        panel=page.locator("#global-releases")
        panel.locator("summary").first.click()
        def load(mode,rows,**opts):
            data=dict(mode=mode,rows=rows,source="Synthetic",basis="Example",**opts)
            panel.get_by_label("Regional release JSON").set_input_files(
                dict(name="test.json",mimeType="application/json",buffer=json.dumps(data).encode()))
        meta=dict(published="2025-02-01",known="2025-02-02",citation="Fixture")
        row=dict(meta,reporter="USA",partner="CAN",flow="Exports",code="A",year="2024",value=100)
        load("Services",[row,dict(row,year="2023",value=10)],unit="USD",edition="Test",classes=["A"])
        expect(panel.locator("tbody tr").first.locator("td").nth(7)).to_have_text("90")
        load("Facilitation",[dict(meta,reporter="USA",article="1",measure="Test",updated="2025-01-01",
             implementation="Reported",singleWindow=None,enquiry=None)],unit="Status")
        expect(panel).to_contain_text("Reported")
        matrix=[dict(meta,reporter="USA" if i<2 else "CAN",product="A" if i%2==0 else "B",
                     year="2024",exports=v,edition="Test") for i,v in enumerate([80,20,20,80])]
        spec=dict(unit="USD",period="2024",edition="Test",reporters=["USA","CAN"],products=["A","B"])
        load("Export complexity",matrix,**spec)
        expect(panel).to_contain_text("1.6")
        panel.get_by_label("Find release rows").fill("CAN")
        expect(panel.locator("tbody tr")).to_have_count(2)
        load("Export complexity",matrix[:-1],**spec)
        expect(panel).to_contain_text("Incomplete matrix")
        load("Climate",[dict(meta,date="2025-01-01",value=-3,normal=-6,quality="Accepted",revision="1")],
             unit="C",start="2025-01-01",end="2025-01-03",kind="Grid",level="2m",location="Cell 1",
             variable="Temperature",history="Grid A",reference="1991–2020")
        expect(panel).to_contain_text("1/3 accepted")
        p=dict(meta,at="2025-01-01T00:00Z",product="Day ahead",price=5,energy=4,congestion=0,loss=1,version="1")
        load("Electricity",[p,dict(p,product="Real time",price=-4,energy=-3,congestion=-2),
             dict(p,product="Real time",at="2025-01-01T01:00Z")],unit="USD/MWh",start=p["at"],
             end="2025-01-01T02:00Z",minutes=60,market="Synthetic",location="Zone 1")
        expect(panel).to_contain_text("negative 1/2")
        expect(panel.locator("tbody tr").nth(1).locator("td").nth(8)).to_have_text("-9")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        page.locator("#atlas-through").fill("2025-02-02")
        expect(panel.locator("tbody tr")).to_have_count(3)
        panel.get_by_text("Clear release").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
        expect(panel.get_by_role("button", name="Load NOAA station sample")).to_be_visible()\n