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
        def serve(route):
            assert "authorization" not in route.request.headers
            pages = []
            for idx, code in enumerate(["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","BN.CAB.XOKA.GD.ZS"]):
                rows = [dict(countryiso3code=c,indicator=dict(id=code),date=year,
                             value=1 if year=="2023" else values[idx])
                        for c, values in [("USA",[2,3,6,-5]),("CAN",[3,2,2,10]),("MEX",[-1,10,7,-8])]
                        for year in ("2023","2024")]
                pages.append([dict(sourceid="2",page=1,pages=1,total=len(rows),lastupdated="2026-02-01"),rows])
            route.fulfill(json=pages)

        if len(sys.argv)<4:
            page.route("**/world-indicators.json",serve)
        page.goto(url+"#desk")
        if len(sys.argv)>=4:
            # Wait for the staged SEC index to finish booting before timing UI interactions.
            page.locator("#monitor-body button").first.wait_for(state="visible",timeout=90000)
        page.get_by_role("button",name="MACRO · Economy",exact=True).click()
        panel = page.locator("#country-cycle")
        panel.locator("summary").click()
        year = panel.get_by_label("Cycle observation year")
        year.fill("2024")
        run = panel.get_by_text("Compare annual cycles")
        run.click()
        expect(panel.locator("tbody tr")).to_have_count(19)
        assert panel.bounding_box()["width"] > width * 0.75
        if len(sys.argv)<4:
            expect(panel).to_contain_text("3/19 complete")
            expect(panel).to_contain_text("Turned negative")
            expect(panel.locator("tbody td").first).to_have_text("CAN")
        else:
            expect(panel).to_contain_text("19/19 complete")
        if width == 1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        year.fill("2026")
        expect(panel.locator("table")).to_have_count(0)
        run.click()
        expect(panel).to_contain_text("completed calendar year")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width, "passed")
        page.close()
    browser.close()
