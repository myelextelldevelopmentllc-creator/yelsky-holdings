"""Loopback only. Verify the public archive and isolate private comparisons."""
import csv
import json
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Run against the local Graphite fixture")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 1280, 1920, 2560, 3440, 390, 320):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#desk")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click(timeout=180000)
        panel = page.locator("#release-analysis")
        panel.locator("summary").first.click()
        date = panel.get_by_label("Known through")
        search = panel.get_by_label("Find rows")
        group = panel.get_by_label("BLS industry")
        compare = panel.get_by_role("button",name="BLS release comparisons",exact=True)
        download = panel.get_by_role("button",name="Export BLS rows",exact=True)
        history = panel.get_by_role("button",name="Release history",exact=True)
        latest = panel.get_by_role("button",name="Latest observations",exact=True)
        records = panel.locator("tbody tr")
        as_of = date.input_value()
        assert as_of in ("2026-11-17","2026-12-25"), as_of
        archive = as_of == "2026-12-25"

        def exported():
            with page.expect_download() as saved:
                download.click()
            with open(saved.value.path(),encoding="utf-8-sig",newline="") as stream:
                return list(csv.DictReader(stream))

        def verify_layout():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert panel.evaluate("""root=>[...root.querySelectorAll("button,input,select")]
                .filter(el=>el.getClientRects().length).every(el=>el.getBoundingClientRect().right<=innerWidth+1)""")

        compare.click()
        expect(group).to_have_value("Total nonfarm")
        expect(panel).to_contain_text("Seasonally adjusted")
        expect(panel).to_contain_text("60 / 60 rows" if archive else "54 / 54 rows")
        expect(records).to_have_count(20)
        verify_layout()
        if archive:
            expect(records.first).to_contain_text("7,739")
            expect(records.first).to_contain_text("Preliminary")
            expect(records.first.locator("td").nth(6)).to_have_text("—")
            expect(records.nth(6)).to_contain_text("7,525")
            expect(records.nth(6).locator("td").nth(6)).to_have_text("0.0")
            expect(records.nth(6).locator("a").first).to_have_attribute("href",
                "https://www.bls.gov/news.release/archives/jolts_12012026.htm")
            expect(records.nth(6).locator("a").last).to_have_attribute("href",
                "https://www.bls.gov/news.release/archives/jolts_11032026.htm")
            data=exported()
            assert len(data)==60 and data[0]["Status"]=="Preliminary"
            assert data[0]["First source"]==data[0]["Δ level (000s)"]==""
            assert data[6]["Level (000s)"]=="7525" and data[6]["First level (000s)"]=="7523"
            assert data[6]["Δ rate (pp)"]=="0" and data[6]["Release ID"]=="USDL-26-1744"
            history.click()
            expect(panel).to_contain_text("114 / 114 rows")
            search.fill("Openings")
            expect(records).to_have_count(19)
            expect(records.nth(2)).to_contain_text("7,523")
            group.select_option("Federal")
            expect(search).to_have_value("")
            expect(records.first.locator("td").nth(3)).to_have_text("125")
            expect(records.nth(6).locator("td").nth(6)).to_have_text("-0.2")
            search.fill("Openings")
            data=exported()
            assert len(data)==19 and all(row["Group"]=="Federal" and row["Measure"]=="Openings" for row in data)
            assert [(row["Status"],row["Level (000s)"]) for row in data if row["Month"]=="2026-09"]==[
                ("Revised","97"), ("Preliminary","104")]
            latest.click()
            group.select_option("Total nonfarm")
        date.fill("2026-11-03")
        expect(records.first).to_contain_text("7,523")
        expect(records.first.locator("a")).to_have_count(1)
        assert "jolts_12012026" not in panel.inner_html()
        data=exported()
        assert len(data)==54 and all(row["Issued"]<="2026-11-03" and row["Known through"]=="2026-11-03" for row in data)
        assert "jolts_12012026" not in json.dumps(data)
        panel.get_by_text("Next rows",exact=True).click()
        expect(records.first).to_contain_text("2026-06")
        date.fill("2026-11-02")
        expect(records.first).to_contain_text("7,079")
        assert "jolts_11032026" not in panel.inner_html()
        date.fill("2026-03-12")
        expect(records).to_have_count(0)
        expect(download).to_have_count(0)
        expect(history).to_be_hidden()
        expect(panel.locator("a")).to_have_count(0)
        date.fill("2026-03-13")
        expect(records).to_have_count(6)
        expect(records.first).to_contain_text("6,946")
        date.fill("2026-12-26")
        expect(panel).to_contain_text("Choose a valid cutoff")
        expect(records).to_have_count(0)
        expect(download).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        date.fill(as_of)
        panel.get_by_text("USDA corn balance",exact=True).click()
        expect(group).to_be_hidden()
        expect(download).to_have_count(0)
        panel.get_by_label("Analysis",exact=True).select_option("JOLTS revisions")
        expect(group).to_be_visible()
        assert "wasde" not in panel.inner_html().lower()

        def load(data):
            panel.locator('input[type=file]').set_input_files(dict(
                name="synthetic.json", mimeType="application/json", buffer=json.dumps(data).encode()))
        a=dict(period="2025-03",area="US",category="Example",issued="2025-05-01",known="2025-05-02",source="Synthetic A",
               Openings=[1500,3.0],Hires=[700,1.5],Separations=[680,1.4],Quits=[460,1.0],Layoffs=[180,0.3],Other=[40,0.1])
        b=dict(a,issued="2025-06-01",known="2025-06-03",source="Synthetic B",Quits=[450,0.9])
        load(dict(analysis="JOLTS revisions",definition="Synthetic",adjustment="SA",rows=[b,a]))
        expect(group).to_be_hidden()
        expect(download).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        expect(panel).to_contain_text("Private extract")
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
        compare.click()
        expect(panel).to_contain_text("No archived BLS release")
        date.fill(as_of)
        expect(download).to_be_visible()
        expect(panel).not_to_contain_text("Synthetic")
        assert panel.locator("input[type=file]").input_value()==""
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"labor revisions and cutoffs passed",flush=True)
        page.close()
    browser.close()
