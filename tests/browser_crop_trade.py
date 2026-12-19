"""Desktop integration check against the local synthetic SEC report."""
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

def check_crop_trade(browser, url, capture=None):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the local Graphite fixture")
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        import json
        page.goto(url+"#desk")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click()
        panel = page.locator("#release-analysis")
        panel.locator("summary").first.click()

        cutoff=panel.get_by_label("Known through")
        original=cutoff.input_value()
        panel.get_by_role("button",name="USDA wheat balance",exact=True).click()
        expect(panel).to_contain_text("USDA historical releases")
        links=panel.locator("a")
        rows=panel.locator("tbody tr")
        expect(links).to_have_count(2)
        expect(rows).to_have_count(4)
        history=panel.get_by_role("button",name="Release history",exact=True)
        latest=panel.get_by_role("button",name="Latest observations",exact=True)
        history.click()
        expect(rows).to_have_count(5)
        expect(rows.nth(2).locator("td").nth(15)).to_have_text("27")
        search=panel.get_by_label("Find rows")
        search.fill("WASDE 677")
        expect(rows).to_have_count(3)
        search.fill("")
        cutoff.fill("2026-11-09")
        expect(panel).not_to_contain_text("WASDE 677")
        latest.click()
        expect(links).to_have_count(1)
        expect(rows).to_have_count(2)
        cutoff.fill("2024-09-11")
        expect(links).to_have_count(0)
        expect(rows).to_have_count(0)
        expect(panel).to_contain_text("No archived wheat report")
        panel.get_by_role("button",name="USDA wheat sales",exact=True).click()
        cutoff.fill("2026-02-19")
        expect(rows).to_have_count(2)
        expect(links).to_have_count(1)
        cutoff.fill("2026-02-26")
        expect(rows).to_have_count(4)
        expect(links).to_have_count(3)
        expect(rows.last.locator("td").nth(6)).to_have_text("-297")
        expect(rows.last.locator("td").nth(11)).to_contain_text("FAS 2026-02-26")
        history.click()
        expect(rows.last.locator("td").nth(8)).to_have_text("—")
        expect(rows).to_have_count(5)
        cutoff.fill("2026-03-12")
        expect(rows).to_have_count(9)
        expect(links).to_have_count(5)
        expect(rows.nth(7).locator("td").nth(8)).to_have_text("0")
        expect(rows.last.locator("td").nth(5)).to_have_text("455.4")
        cutoff.fill("2026-03-04")
        expect(rows).to_have_count(5)
        expect(links).to_have_count(3)
        expect(panel).not_to_contain_text("FAS 2026-03-12")
        cutoff.fill(original)

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))

        common=dict(area="Example A",commodity="Corn",unit="kt",definition="Synthetic",adjustment="NSA")
        a=dict(seasonStart="2025-09-01",seasonEnd="2026-08-31",vintage="A",issued="2025-08-02",known="2025-08-03",
               source="Example",status="Forecast",opening=10,production=100,imports=10,domestic=80,exports=20,ending=20)
        b=dict(a,vintage="B",issued="2025-10-01",known="2025-10-05",production=110,ending=30)
        load(dict(common,analysis="Crop balance",useBasis="Domestic plus exports",rows=[b,a]))
        expect(panel).to_contain_text("Private extract")
        expect(links).to_have_count(0)
        cells=panel.locator("tbody td")
        expect(cells.nth(11)).to_have_text("30")
        expect(cells.nth(12)).to_have_text("10")
        history.click()
        expect(rows).to_have_count(2)
        expect(rows.last.locator("td").nth(9)).to_have_text("10")
        cutoff.fill("2025-10-04")
        expect(rows).to_have_count(1)
        latest.click()
        expect(cells.nth(11)).to_have_text("20")
        expect(cells.nth(12)).to_have_text("—")
        sales=dict(common,analysis="Export sales",destination="Example B")
        w=dict(a,issued="2025-10-01",known="2025-10-02",period="2025-09-11",netSales=10,shipped=8,outstanding=51)
        x=dict(w,period="2025-09-18",netSales=-2,shipped=12,outstanding=37)
        load(dict(sales,rows=[w,x]))
        expect(panel.locator("tbody tr")).to_have_count(2)
        expect(cells.nth(18)).to_have_text("-14")
        expect(cells.nth(20)).to_have_text("0")
        if width==1440 and capture:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=capture)
        load(dict(sales,rows=[dict(w,destination="Other")]))
        expect(panel).to_contain_text("Mixed destination")
        expect(panel.locator("table")).to_have_count(0)
        expect(history).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width, "USDA wheat releases, cutoffs and private isolation passed", flush=True)
        page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_crop_trade(browser, url, sys.argv[2] if len(sys.argv)>2 else None)
        browser.close()
