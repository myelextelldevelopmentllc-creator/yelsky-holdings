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
        panel=page.locator("#forecast-review")
        panel.locator("summary").first.click()
        f=dict(edition="Jan",source="Synthetic",issued="2025-01-10",target="2025-02",value=100)
        a=dict(issued="2025-03-02",target=f["target"],value=90,source="Synthetic")
        packet=dict(series="WTI",region="US",origin="Synthetic",unit="USD/bbl",scenario="Base",
                    forecasts=[f,dict(f,issued="2025-01-20",value=94),dict(f,issued="2025-02-01",target="2025-03")],
                    actuals=[a,dict(a,issued="2025-03-10",value=89)])
        panel.get_by_label("Forecast JSON").set_input_files(
            dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        expect(panel).to_contain_text("1 / 2")
        expect(panel).to_contain_text("Superseded")
        expect(panel).to_contain_text("Awaiting actual")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Actual vintage").select_option("Latest known")
        expect(panel).to_contain_text("2025-03-10")
        panel.get_by_label("Known through").fill("2025-03-01")
        expect(panel).to_contain_text("0 / 2")
        expect(panel).not_to_contain_text("2025-03-10")
        panel.get_by_text("Clear forecasts").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
