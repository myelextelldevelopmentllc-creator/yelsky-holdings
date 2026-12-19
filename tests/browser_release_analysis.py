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
        page.goto(url+"#desk")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click()
        panel=page.locator("#release-analysis")
        panel.locator("summary").first.click()
        def load(mode,rows):
            packet=dict(analysis=mode,definition="Synthetic",adjustment="NSA",rows=rows,targetYear=2025)
            panel.get_by_label("Aggregate JSON").set_input_files(
                dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        a=dict(area="US",category="Synthetic",period="2024-Q4",known="2025-03-01",source="Synthetic",
               lendingGrowth=1,spreadBp=100,delinquency=2)
        load("Credit cycle",[a,dict(a,period="2025-Q1",known="2025-05-31",lendingGrowth=-1,spreadBp=150,delinquency=3)])
        expect(panel.locator("tbody")).to_contain_text("Watch")
        panel.get_by_label("Known through").fill("2025-04-30")
        expect(panel.locator("tbody")).not_to_contain_text("Watch")
        panel.get_by_label("Known through").fill("2025-12-31")
        records=[dict(area=region,category="Synthetic",period=year,known=f"{year}-12-30",source="Synthetic",**{"yield":base+year-2020})
                 for region,base in zip(["A","B","C","D"],[10,11,12,13]) for year in range(2020,2026)]
        load("Yield validation",records)
        expect(panel).to_contain_text("MAE")
        expect(panel.locator("tbody tr").first.locator("td").nth(1)).to_have_text("2025")
        expect(panel.locator("tbody tr")).to_have_count(4)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Known through").fill("2024-12-31")
        expect(panel).to_contain_text("No matched outcomes")
        expect(panel).not_to_contain_text("2025-12-30")
        panel.get_by_text("Clear extract",exact=True).click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
