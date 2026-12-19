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
        panel = page.locator("#release-analysis")
        panel.locator("summary").first.click()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))
        a=dict(period="2025-03",area="US",category="Example",issued="2025-05-01",known="2025-05-02",source="Synthetic A",
               Openings=[1500,3.0],Hires=[700,1.5],Separations=[680,1.4],Quits=[460,1.0],Layoffs=[180,0.3],Other=[40,0.1])
        b=dict(a,issued="2025-06-01",known="2025-06-03",source="Synthetic B",Quits=[450,0.9])
        load(dict(analysis="JOLTS revisions",definition="Synthetic",adjustment="SA",rows=[b,a]))
        records=panel.locator("tbody tr")
        expect(records).to_have_count(6)
        expect(records.nth(3).locator("td").nth(6)).to_have_text("-10")
        expect(records.nth(3).locator("td").nth(7)).to_have_text("-0.1")
        if width==1440 and len(sys.argv)>2:
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Find rows").fill("Quits")
        expect(records).to_have_count(1)
        panel.get_by_label("Known through").fill("2025-06-02")
        expect(records.first.locator("td").nth(4)).to_have_text("460")
        expect(records.first).not_to_contain_text("Synthetic B")
        panel.get_by_label("Known through").fill("2025-05-01")
        expect(records).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"labor revisions and cutoffs passed")
        page.close()
    browser.close()
