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
        page.goto(url)
        panel = page.locator("#market-activity")
        panel.locator("summary").first.click()
        base=dict(start="2024-11-01",end="2024-11-30",known="2024-12-04",published="2024-12-03",
                  definition="Test",source="Synthetic",id="A",universe="Test",version="a",citation="Table 1")
        block=dict(base,kind="block",atsTrades=1,otherTrades=3,atsShares=500,otherShares=500)
        rows=[dict(block,version="b",known="2024-12-10",published="2024-12-09",atsTrades=3),block,
              dict(base,kind="registrations",firms=None,coverage="Partial",registration="Broker-dealers"),
              dict(base,kind="structured",product="CMBS",issuerClass="Non-agency",vintage="2020",rating=None,term="15Y",
                   couponPct=4,price=98.25,priceBasis="% par",volume=80,volumeUnit="USD m",volumeStatus="Capped",frequency="Monthly")]
        panel.get_by_label("Local aggregates").set_input_files(
            dict(name="example.json",mimeType="application/json",buffer=json.dumps(rows).encode()))
        expect(panel.locator("table")).to_have_count(3)
        expect(panel.locator("tbody").first).to_contain_text("Earlier")
        expect(panel.locator("tbody").last).to_contain_text("Capped")
        expect(panel.locator("tbody").nth(1)).to_contain_text("Broker-dealers")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2024-12-09")
        expect(panel.locator("tbody").first.locator("tr")).to_have_count(1)
        expect(panel.locator("tbody").first).to_contain_text("25")
        panel.get_by_label("Known through").fill("2024-12-03")
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
