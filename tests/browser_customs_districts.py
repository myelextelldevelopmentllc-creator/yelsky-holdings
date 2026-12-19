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
        panel=page.locator("#customs-districts")
        panel.locator("summary").first.click()
        a=dict(month="2025-01",product="010101",district="01",partner="CAN",known="2025-03-02",citation="Synthetic",value=100)
        b=dict(a,month="2025-02",known="2025-04-01",value=130)
        packet=dict(source="USITC DataWeb",unit="USD",flow="general imports",basis="Customs",edition="HS2022",
                    rows=[a,b,dict(a,known="2025-05-01",value=80),dict(a,partner="MEX",value=None),
                          dict(b,partner="MEX"),dict(b,district="02")])
        panel.get_by_label("District trade JSON").set_input_files(
            dict(name="trade.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        expect(panel).to_contain_text("1 / 3 matched pairs")
        expect(panel).to_contain_text("62.50%")
        expect(panel).to_contain_text("Withheld")
        expect(panel).to_contain_text("Absent")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Partner economy").select_option("MEX")
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel).to_contain_text("0 / 1 matched pairs")
        page.locator("#atlas-through").fill("2025-04-30")
        expect(panel).to_contain_text("30.00%")
        expect(panel).not_to_contain_text("2025-05-01")
        page.locator("#atlas-through").fill("2025-02-01")
        expect(panel.locator("table")).to_have_count(0)
        expect(panel).to_contain_text("No observations")
        page.get_by_text("Import dated observations",exact=True).click()
        page.locator("#atlas-clear").click()
        expect(panel.get_by_label("District trade JSON")).to_have_value("")
        page.locator("#atlas-through").fill("2025-04-30")
        panel.get_by_label("District trade JSON").set_input_files(
            dict(name="again.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        expect(panel).to_contain_text("30.00%")
        panel.get_by_text("Clear district trade").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
