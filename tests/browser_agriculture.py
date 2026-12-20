"""Desktop integration check against the local synthetic SEC report."""
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check_agriculture(browser, url, screenshot=None):
    if urlsplit(url).hostname != "127.0.0.1":
        raise SystemExit("Run against the local Graphite fixture")
    for width in (1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(4500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#desk")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click()
        corn = page.locator("#nass-corn")
        corn.locator("summary").click()
        expect(corn.locator("input[type=file]")).to_have_count(0)
        expect(corn.get_by_role("status")).to_contain_text("Iowa · 7 reported seasons")
        years = corn.locator("table").first.locator("tbody tr")
        expect(years).to_have_count(7)
        expect(years.last.locator("td").nth(1)).to_have_text("210")
        expect(years.last.locator("td").nth(6)).to_have_text("-42.5")
        expect(years.last.locator("a")).to_have_attribute("href",
            "https://esmis.nal.usda.gov/sites/default/release-files/795725/cropan26.pdf#page=10")
        expect(corn.locator("table").last.locator("tbody tr")).to_have_count(3)
        measure = corn.get_by_label("Measure", exact=True)
        measure.select_option("production")
        expect(corn.get_by_role("status")).to_contain_text("1,000 acres · 1,000 bushels")
        expect(years.first.locator("td").nth(1)).to_have_text("13,200")
        expect(years.first.locator("td").nth(2)).to_have_text("2,772,000")
        expect(years.first.locator("td").nth(4)).to_have_text("+5.522")
        expect(years.first.locator("a").first).to_have_attribute("href",
            "https://esmis.nal.usda.gov/sites/default/release-files/795725/cropan26.pdf#page=9")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        cutoff = corn.get_by_label("Known through")
        cutoff.fill("2026-01-11")
        expect(years).to_have_count(6)
        expect(corn.locator('a[href*="cropan26"]')).to_have_count(0)
        expect(years.first.locator("td").first).to_have_text("2024")
        measure.select_option("yield")
        expect(corn.get_by_role("status")).to_contain_text("bushels per harvested acre")
        cutoff.fill("2022-01-12")
        expect(years.last.locator("td").nth(1)).to_have_text("205")
        cutoff.fill("2023-01-12")
        expect(years.nth(2).locator("td").nth(2)).to_have_text("-1")
        corn.get_by_label("State", exact=True).select_option("Maine")
        expect(corn.get_by_role("status")).to_contain_text("Maine · 0 reported seasons")
        expect(years.first.locator("td").nth(1)).to_have_text("—")
        cutoff.fill("2022-01-11")
        expect(corn.locator("table, a")).to_have_count(0)
        cutoff.fill("2026-01-12")
        corn.get_by_label("State", exact=True).select_option("Iowa")
        expect(years.last.locator("td").nth(6)).to_have_text("-42.5")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        measure.select_option("stages")
        expect(years).to_have_count(14)
        cutoff.fill("2025-09-14")
        expect(years).to_have_count(11)
        expect(corn.locator('a[href*="prog3725"]')).to_have_count(0)
        cutoff.fill("2025-09-15")
        expect(years).to_have_count(14)
        expect(corn.get_by_role("status")).to_contain_text("USDA NASS through 2025-09-15")
        expect(years.first.locator("td")).to_have_text([
            "2025-09-14", "Dented", "90", "80", "+10", "83",
            "2020–2024", "89", "+1", "2025-09-15 ↗"])
        expect(years.nth(2).locator("a")).to_have_attribute("href",
            "https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/w37658447/9g550h40j/prog3725.pdf#page=2")
        corn.get_by_label("State", exact=True).select_option("Delaware")
        expect(corn.get_by_role("status")).to_contain_text("outside the 18 reporting states")
        expect(corn.locator("table, a")).to_have_count(0)
        corn.get_by_label("State", exact=True).select_option("Iowa")
        cutoff.fill("2024-05-19")
        expect(corn.locator("table, a")).to_have_count(0)
        cutoff.fill("2024-05-20")
        expect(years).to_have_count(2)
        expect(years.first.locator("td").nth(8)).to_have_text("-8")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        print(width, "USDA corn growth stages, publication cutoffs and source links passed", flush=True)
        measure.select_option("holdout")
        expect(corn.locator("table, a")).to_have_count(0)
        cutoff.fill("2025-05-19")
        expect(years).to_have_count(2)
        expect(years.first.locator("td")).to_have_text([
            "Planted", "2025-05-19 ↗", "+6", "10 / 17", "174", "124.8", "189", "174", "—", "—"])
        expect(corn.locator('a[href*="cropan26"]')).to_have_count(0)
        peers = corn.locator("table").last.locator("tbody tr")
        expect(peers).to_have_count(10)
        expect(peers.filter(has_text="Iowa")).to_have_count(0)
        corn.get_by_label("Inspect 2024 peers").select_option("Emerged")
        expect(peers).to_have_count(9)
        cutoff.fill("2026-01-11")
        expect(years).to_have_count(7)
        expect(corn.locator("table")).to_have_count(2)
        cutoff.fill("2026-01-12")
        expect(years.first.locator("td").nth(8)).to_have_text("210")
        expect(years.first.locator("td").nth(9)).to_have_text("-36")
        expect(corn.locator('a[href*="cropan26"]')).to_have_count(1)
        expect(corn.locator("table").nth(1).locator("tbody tr").first.locator("td")).to_have_text(
            ["Planted", "18", "23", "21.833", "26.142", "13 / 18"])
        expect(corn).to_contain_text("0 of 7 stages had lower mean absolute error")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        cutoff.fill("2025-05-18")
        expect(corn.locator("table, a")).to_have_count(0)
        expect(corn.get_by_label("Inspect 2024 peers")).to_have_count(0)
        print(width, "USDA stage holdout, date rewind and peer evidence passed", flush=True)
        corn.locator("summary").click()
        print(width, "USDA corn history, revision, reporting gaps and cutoff passed")
        panel=page.locator("#release-analysis")
        panel.locator("summary").first.click()
        def load(mode,rows,**kwargs):
            packet=dict(analysis=mode,definition="Synthetic",adjustment="NSA",rows=rows,**kwargs)
            panel.get_by_label("Aggregate JSON").set_input_files(
                dict(name="synthetic.json",mimeType="application/json",buffer=json.dumps(packet).encode()))
        base=dict(area="Zone A",category="Synthetic",known="2025-05-15",source="Fixture")
        rows=[dict(base,area=region,period=year,known=f"{year+1}-01-10",**{"yield":year-1900})
              for year in range(2018,2026) for region in "ABCDE"]
        load("Yield seasons",rows,targetYears=[2023,2024,2025])
        expect(panel.locator("tbody tr")).to_have_count(3)
        expect(panel.locator("tbody tr").last.locator("td").nth(3)).to_have_text("5")
        panel.get_by_label("Known through").fill("2025-12-31")
        expect(panel.locator("tbody tr").last.locator("td").nth(3)).to_have_text("0")
        row=dict(base,seasonStart="2025-02-01",seasonEnd="2025-11-30",period="2025-05-02",
                 stage="Planted",cropClass="Cereal",confidencePct=85,coveragePct=88,progressPct=36,ndvi=.56)
        load("Crop progress",[row,dict(row,period="2025-05-09",progressPct=57,ndvi=.59)])
        expect(panel.locator("tbody tr").last.locator("td").nth(5)).to_have_text("21")
        if width == 1440 and screenshot:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=screenshot)
        load("Crop progress",[dict(row,coveragePct=0)])
        expect(panel).to_contain_text("positive coverage")
        expect(panel.locator("table")).to_have_count(0)
        cell=dict(base,period="2024",landClass="Pasture",valuePerAcre=1500,rentPerAcre=30,weight=3,stratum="A",uncertainty="CV 4%")
        load("Farmland",[cell,dict(cell,stratum="B",weight=1,valuePerAcre=2500)],expectedStrata=["A","B"])
        expect(panel.locator("tbody")).to_contain_text("1,750")
        panel.get_by_label("Known through").fill("2025-05-14")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear extract",exact=True).click()
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        check_agriculture(browser, sys.argv[1].rstrip("/") + "/", sys.argv[2] if len(sys.argv) > 2 else None)
        browser.close()
