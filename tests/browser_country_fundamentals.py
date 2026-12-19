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
        page.get_by_text("Import permitted World Bank WDI data",exact=True).click()
        page.locator("#economy-rights").check()
        files=[]
        for j,code in enumerate(["GC.DOD.TOTL.GD.ZS","GC.BAL.CASH.GD.ZS","BX.KLT.DINV.WD.GD.ZS","SL.GDP.PCAP.EM.KD","FI.RES.TOTL.MO"]):
            meta=dict(sourceid="2",page=1,pages=1,total=3,lastupdated="2025-04-01")
            rows=[dict(countryiso3code=c,country=dict(value="Synthetic "+c),indicator=dict(id=code),
                       date="2024",value=10-i if j==0 else i) for i,c in enumerate(["BRA","IND","ZAF"])]
            files.append(dict(name=code+".json",mimeType="application/json",buffer=json.dumps([meta,rows]).encode()))
        page.locator("#economy-import").set_input_files(files)
        expect(page.locator("#economy-status")).to_contain_text("15 unique")
        panel=page.locator("#country-fundamentals")
        panel.get_by_label("Emerging markets list").fill("BRA,IND,ZAF,IDN")
        run=panel.get_by_text("Compare investment conditions")
        run.click()
        expect(panel).to_contain_text("3/4 complete")
        expect(panel.locator("tbody tr").first.locator("td").last).to_have_text("100")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Universe date").fill("2025-03-31")
        run.click()
        expect(panel).to_contain_text("Check WDI")
        expect(panel.locator("table")).to_have_count(0)
        page.locator("#economy-clear").click()
        expect(panel.get_by_label("Emerging markets list")).to_have_value("")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
