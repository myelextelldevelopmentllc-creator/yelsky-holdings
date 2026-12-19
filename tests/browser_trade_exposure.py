"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_trade_exposure(browser, url, capture=None):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the local Graphite fixture")
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        page.goto(url+"#identity")
        panel = page.locator("#trade-exposure")
        panel.locator("summary").first.click()

        panel.get_by_role("button",name="US mineral reliance").click()
        expect(panel).to_contain_text("20 of 20 selected")
        expect(panel.locator("tbody tr")).to_have_count(15)
        panel.get_by_role("button",name="More results").click()
        expect(panel.locator("tbody tr")).to_have_count(5)
        panel.get_by_label("Mineral or source country").fill("cobalt Finland")
        expect(panel.locator("tbody td").nth(1)).to_have_text("79")
        cutoff=panel.get_by_label("Through",exact=True)
        original=cutoff.input_value()
        cutoff.fill("2026-05-26")
        expect(panel.locator("a,table")).to_have_count(0)
        cutoff.fill("2026-05-27")
        expect(panel.locator("a")).to_have_attribute("href","https://pubs.usgs.gov/periodicals/mcs2026/mcs2026.pdf#page=15")
        cutoff.fill(original)
        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        p=dict(permitted=True,edition="v1",method="Synthetic",unit="USD million")
        a=dict(id="A",published="2025-02-02",known="2025-02-03",source="Test",year=2024)
        body=panel.locator("tbody")
        status=panel.get_by_role("status")
        m=dict(a,sectors=["Test A","Test B"],coefficients=[[0,0.5],[0.2,0]],demand=[90,0])
        load(dict(p,mode="Requirements",rows=[m]))
        expect(panel.locator("a")).to_have_count(0)
        expect(panel.get_by_label("Mineral or source country")).to_have_count(0)
        expect(body.locator("tr")).to_have_count(2)
        expect(body.locator("td").nth(5)).to_have_text("100")
        if width==1440 and capture:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=capture)
        load(dict(p,mode="Value added",rows=[dict(a,economy="A",partner="B",industry="Test",domestic=30,foreign=70)]))
        expect(body).to_contain_text("70")
        f=dict(a,home="A",host="B",industry="Trade",affiliate="Org",sales=10,jobs=5,capex=3,valueAdded=4,research=None,exports=6,imports=2)
        load(dict(p,mode="Affiliates",rows=[f]))
        expect(body).to_contain_text("Trade")
        mineral=dict(a,mineral="Example",market="M",confidence="Test",imports=100,exports=30,consumption=200,
                     issuer=None,usage=None,producers=[dict(area="A",amount=50),dict(area="B",amount=50)])
        load(dict(p,mode="Minerals",unit="tonnes",rows=[mineral]))
        expect(body).to_contain_text("5,000")
        panel.get_by_label("Through").fill("2025-02-01")
        expect(body).to_have_count(0)
        panel.get_by_text("Clear trade",exact=True).click()
        expect(status).to_have_text("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "USGS mineral reliance, dates, filters and local extracts passed", flush=True)
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_trade_exposure(browser, sys.argv[1].rstrip("/") + "/", sys.argv[2] if len(sys.argv)>2 else None)
        browser.close()
