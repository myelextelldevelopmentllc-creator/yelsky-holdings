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
        panel=page.locator("#macro-evidence > details").filter(has=page.get_by_label("Published extract JSON"))
        panel.locator("summary").first.click()
        def load(source,rows,**props):
            data=json.dumps(dict(source=source,rows=rows,**props)).encode()
            panel.get_by_label("Published extract JSON").set_input_files(dict(name="extract.json",mimeType="application/json",buffer=data))
        meta=dict(release="2025-02-10",vintage="2025-02-10",citation="Synthetic")
        a=dict(meta,period="2024-12",value=98,region="Canada")
        b=dict(a,period="2025-01",value=99)
        load("OECD CLI",[a,b,dict(b,vintage="2025-03-10",value=101),dict(b,region="Japan",value=None)],adjustment="Seasonally adjusted")
        expect(panel).to_contain_text("Withheld")
        expect(panel.locator("tbody tr")).to_have_count(3)
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Filter rows").fill("Japan")
        expect(panel.locator("tbody tr")).to_have_count(1)
        panel.get_by_label("Vintage through").fill("2025-02-28")
        expect(panel).not_to_contain_text("2025-03-10")
        load("WFE",[a,b],series="Domestic listings",scope="Synthetic board",unit="count",adjustment="NSA")
        expect(panel).to_contain_text("Domestic listings")
        expect(panel).to_contain_text("1.0204")
        load("ZBP",[dict(meta,withheld=[],year=2023,area="01001",naics="all",employment=48,establishments=4,payroll=None)],
             concordance=[dict(area="01001",name="Synthetic postal area",known="2025-02-10",
                               vintage="2023",system="ZIP",source="Synthetic")],
             geographyVintage="2023",naicsEdition="2022",coverage="Employers")
        expect(panel).to_contain_text("12.00")
        expect(panel).to_contain_text("postal ZIP")
        expect(panel).to_contain_text("Synthetic postal area")
        load("PSEO",[dict(meta,withheld=["employed"],institution="Test University",cip="01",degree="BA",cohort="2016-2018",
             horizon=5,median=55000,employed=0)],dollarYear=2022,coverage="Reporting schools")
        expect(panel).to_contain_text("55,000")
        expect(panel).to_contain_text("Withheld")
        panel.get_by_label("Vintage through").fill("2024-01-01")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear extract").click()
        expect(panel.get_by_label("Published extract JSON")).to_have_value("")
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
