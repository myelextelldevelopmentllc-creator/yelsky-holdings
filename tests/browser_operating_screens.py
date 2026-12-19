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
        page.goto(url+"#universe")
        panel=page.locator("#operating-screens")
        panel.locator("summary").first.click()
        current=dict(end="2025-12-31",filed="2026-02-01",source="Synthetic",ebit=10,operatingNwc=10,ppe=40,
                     sales=100,cogs=70,assets=100,currentAssets=30,receivables=12,sga=25,depreciation=5,
                     currentLiabilities=15,longDebt=20,continuingIncome=5,cfo=5)
        prior=dict(current,end="2024-12-31",filed="2025-02-01")
        a=dict(cik="0000000001",sector="operating",sic="3531",ev=100,evDate="2026-03-01",evSource="Synthetic",current=current,prior=prior)
        packet=dict(rows=[a,dict(a,cik="0000000002",ev=200),dict(a,cik="0000000003",sic="6021")],
                    unit="USD",universe="Synthetic",asOf=a["evDate"])
        def load(data):
            panel.get_by_label("Operating company JSON").set_input_files(
                dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(data).encode()))
        load(packet)
        expect(panel).to_contain_text("2 ranked · 2 scored")
        expect(panel).to_contain_text("20.00%")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Operating model").select_option(index=1)
        expect(panel).to_contain_text("-2.480")
        panel.get_by_label("Filter CIK").fill("02")
        expect(panel.locator("tbody tr")).to_have_count(1)
        panel.get_by_label("Filter CIK").fill("")
        panel.get_by_label("Operating model").select_option(index=2)
        expect(panel).to_contain_text("Sector or classification")
        load(dict(packet,rows=[a,a]))
        expect(panel).to_contain_text("unique ten-digit")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear companies").click()
        expect(panel.get_by_label("Operating company JSON")).to_have_value("")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
