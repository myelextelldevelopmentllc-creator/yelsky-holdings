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
        base=dict(area="US",category="Synthetic",source="Synthetic",known="2025-02-01",period="2025-01-17")
        stocks=dict(base,commercial=120,strategic=None)
        load("Oil inventories",[stocks,dict(stocks,period="2025-01-10",commercial=100)])
        expect(panel.locator("tbody tr").first.locator("td").nth(5)).to_have_text("20")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        notice=dict(base,kind="TBT",products="Synthetic",status="Notified",deadline="2025-05-01")
        load("SPS and TBT notices",[notice,dict(notice,known="2025-05-20",deadline="2025-07-01")])
        expect(panel).to_contain_text("2025-07-01")
        panel.get_by_label("Known through").fill("2025-05-01")
        expect(panel).to_contain_text("Due today")
        expect(panel).not_to_contain_text("2025-07-01")
        load("Quantitative restrictions",[dict(base,measure="Quota",tariffLine="010101",start="2025-06-01",
                                                end=None,justification="Synthetic",status="Notified")])
        expect(panel).to_contain_text("Future")
        expect(panel).to_contain_text("010101")
        panel.get_by_text("Clear extract",exact=True).click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
