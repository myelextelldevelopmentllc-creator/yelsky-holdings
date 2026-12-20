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
        panel=page.locator("#economic-accounts > details").filter(has=page.get_by_label("Aggregate JSON"))
        official=page.locator("#state-quarterly tbody tr")
        observations=official.count()
        assert observations > 0
        panel.locator("summary").first.click()
        def load(mode,rows):
            packet=dict(analysis=mode,definition="Synthetic · Annual employment",rows=rows)
            panel.get_by_label("Aggregate JSON").set_input_files(
                dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        a=dict(area="Region",category="Industrials",year=2022,known="2025-01-01",source="Synthetic",
               localIndustry=10,localTotal=100,nationalIndustry=100,nationalTotal=2000)
        b=dict(a,year=2023,localIndustry=15,localTotal=110,nationalIndustry=120,nationalTotal=2200)
        load("Industry specialization",[a,b,dict(b,area="Second",localIndustry=None)])
        expect(panel).to_contain_text("Same release")
        expect(panel.locator("tbody tr").first.locator("td").nth(2)).to_have_text("2023")
        expect(panel.locator("tbody")).not_to_contain_text("2,022")
        expect(panel).to_contain_text("2.5")
        expect(panel).to_contain_text("suppressed")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Find rows").fill("Second")
        expect(panel.locator("tbody tr")).to_have_count(1)
        panel.get_by_label("Known through").fill("2024-12-31")
        expect(panel.locator("table")).to_have_count(0)
        expect(official).to_have_count(observations)
        panel.get_by_label("Known through").fill("2025-02-01")
        load("Federal fiscal accounts",[dict(a,authority=9,obligations=8,outlays=6,agencyOutlays=10)])
        expect(panel).to_contain_text("Check coverage")
        panel.get_by_label("Analysis",exact=True).select_option("Household saving")
        expect(panel.locator("table")).to_have_count(0)
        expect(official).to_have_count(observations)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
