"""Check private scoring and replacement with a synthetic published batch."""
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
    for width in (320, 390, 1440, 1280, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        published = [[dict(sourceid="2", page=1, pages=1, total=2, lastupdated="2026-01-02"),
                      [dict(countryiso3code="BRA", country=dict(value="Public fixture"),
                            indicator=dict(id="NY.GDP.MKTP.KD.ZG"), date=year, value=value)
                       for year, value in zip(["2025","2024"],[0,-2])]]]
        page.route(url+"world-indicators.json",lambda r:r.fulfill(json=published))
        page.goto(url+"#desk")
        page.wait_for_function("window.yelskyReportReady === true")
        page.get_by_role("button",name="MACRO · Economy",exact=True).click()
        expect(page.locator("#economy-status")).to_contain_text("World Bank WDI",timeout=20000)
        panel=page.locator("#country-fundamentals")
        all_published=panel.get_by_role("button",name="Compare all eligible economies")
        export=panel.get_by_role("button",name="Export cohort CSV")
        all_published.click()
        expect(panel.locator("tbody tr")).to_have_count(5)
        expect(export).to_be_enabled()
        page.get_by_text("Import permitted World Bank WDI data",exact=True).click()
        page.locator("#economy-rights").check()
        files=[]
        for j,code in enumerate(["GC.DOD.TOTL.GD.ZS","GC.BAL.CASH.GD.ZS","BX.KLT.DINV.WD.GD.ZS","SL.GDP.PCAP.EM.KD","FI.RES.TOTL.MO"]):
            meta=dict(sourceid="2",page=1,pages=1,total=3,lastupdated="2025-04-01")
            rows=[dict(countryiso3code=c,country=dict(value="Synthetic "+c),indicator=dict(id=code),
                       date="2024",value=10-i if j==0 else i) for i,c in enumerate(["BRA","IND","ZAF"])]
            files.append(dict(name=code+".json",mimeType="application/json",buffer=json.dumps([meta,rows]).encode()))
        page.locator("#economy-import").set_input_files(files)
        expect(page.locator("#economy-status")).to_contain_text("15 unique")
        expect(export).to_have_count(0)
        expect(all_published).to_be_disabled()
        expect(panel.get_by_text("Compare published indicators",exact=True)).to_be_disabled()
        expect(panel).not_to_contain_text("Public fixture")
        panel.get_by_label("Economy codes").fill("BRA,IND,ZAF,IDN")
        run=panel.get_by_text("Compare investment conditions")
        run.click()
        expect(panel).to_contain_text("3/4 complete")
        expect(panel).to_contain_text("Private WDI file")
        expect(export).to_have_count(0)
        expect(panel.locator("tbody tr").first.locator("td").last).to_have_text("100")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("node=>node.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Universe date").fill("2025-03-31")
        run.click()
        expect(panel).to_contain_text("Check WDI")
        expect(panel.locator("table")).to_have_count(0)
        page.locator("#economy-official").click()
        expect(page.locator("#economy-status")).to_contain_text("World Bank WDI",timeout=20000)
        expect(run).to_be_hidden()
        expect(panel.get_by_label("Economy codes")).to_have_value("")
        expect(panel).not_to_contain_text("Private WDI file")
        panel.get_by_label("Comparison year").select_option("2025")
        all_published.click()
        expect(panel).to_contain_text("Public fixture")
        with page.expect_download() as download:
            export.click()
        with download.value.path().open(encoding="utf-8-sig",newline="") as stream:
            saved=list(csv.DictReader(stream))
        assert len(saved)==5 and all(r["Economy"]=="Public fixture" for r in saved)
        assert saved[0]["End value"]=="0" and saved[0]["Change"]=="2"
        assert "Synthetic" not in str(saved)
        page.locator("#economy-clear").click()
        expect(all_published).to_be_disabled()
        expect(export).to_have_count(0)
        expect(panel.get_by_label("Economy codes")).to_have_value("")
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"passed")
        page.close()
    browser.close()
