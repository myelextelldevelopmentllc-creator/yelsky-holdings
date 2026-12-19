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
        from datetime import date, timedelta
        page.goto(url)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts").click()
        import json
        panel=page.locator("#constituent-review")
        panel.locator("summary").first.click()
        as_of,previous,formation,skip="2025-05-02","2025-05-01","2024-05-02","2025-04-02"
        def point(value,date=as_of):
            return dict(date=date,known=date,value=value)
        a=dict(id="A",source="Synthetic",sector="Industry",start="2020-01-01",end=None,
               priorIndex=point(100,previous),endIndex=point(110),formationIndex=point(80,formation),
               skipIndex=point(100,skip),trailingCash=point(2),close=point(50),marketCap=point(100))
        packet=dict(universe="Synthetic",unit="USD",basis="total return",membershipKnown=previous,
                    formation=formation,skip=skip,previous=previous,asOf=as_of,
                    rows=[a,dict(a,id="B",endIndex=point(90),marketCap=point(50)),dict(a,id="C",endIndex=None)])
        panel.get_by_label("Constituent JSON").set_input_files(
            dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        expect(panel).to_contain_text("3 members")
        expect(panel.locator("tbody tr").first.locator("td").nth(7)).to_have_text("50")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        menu=panel.get_by_label("Constituent analysis")
        for key,value in [("momentum","25"),("yieldRate","4"),("cap","50")]:
            menu.select_option(key)
            expect(panel.locator("tbody tr").first.locator("td").nth(3)).to_have_text(value)
        panel.get_by_text("Clear universe").click()
        expect(panel.locator("table")).to_have_count(0)
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
