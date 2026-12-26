"""Loopback SEC table and download checks for the generated fixture or a December archive."""
import csv
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
archive = "--archive" in sys.argv
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback report")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":1280,"height":960},service_workers="block")
    page.set_default_timeout(40000)
    errors = []
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("**/*",lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    if archive:
        # Keep a reference to the actual decoded row for the in-memory
        # contradiction test. Do not rewrite the report or archived files.
        page.add_init_script("""{
          const read=Response.prototype.json;
          Response.prototype.json=async function(...args){
            const data=await read.apply(this,args);
            const owner=data?.rows?.find(r=>r.ticker==="MSFT");
            if(owner) {
              window.testIssuer=owner;
              Response.prototype.json=read;
            }
            return data;
          };
        }""")
    page.goto(url+"#brain",wait_until="domcontentloaded")
    box = page.locator("#evidence-tables")
    box.locator("summary").click(timeout=180000)
    query = box.get_by_label("Tickers or CIKs")
    rows = box.locator("tbody tr")
    save = box.get_by_text("Export SEC table",exact=True)
    period = box.get_by_label("Reporting basis")
    date = box.get_by_label("Table filed before")
    for width in (1280,1440,1920,2560,3440,390,320):
        page.set_viewport_size({"width":width,"height":960})
        # Reuse the loaded archive and exercise selection after resizing.
        if width!=1280:
            date.fill(date.get_attribute("max"))
            period.select_option("all")
            box.get_by_text("Clear fields",exact=True).click()
            for field in ("Revenue","Net income","Assets"):
                box.get_by_label(field,exact=True).check()
        query.fill("AAPL, 320193, MSFT")
        expect(rows).to_have_count(10)
        if archive and width==1280:
            with page.expect_download() as download:
                save.click()
            with open(download.value.path(),encoding="utf-8-sig",newline="") as stream:
                all_rows = list(csv.DictReader(stream))
            assert len(all_rows)==16
            assert len({(r["cik"],r["key"],r["basis"]) for r in all_rows})==16
            assert {r["cik"] for r in all_rows}=={"0000320193","0000789019"}
            assert all(r["start"]=="" for r in all_rows if r["basis"] in ("point_in_time","year_end"))
        box.get_by_text("Next rows",exact=True).click()
        expect(rows).to_have_count(6)
        box.get_by_text("Clear fields",exact=True).click()
        expect(rows).to_have_count(0)
        expect(save).to_be_disabled()
        box.get_by_label("Revenue",exact=True).check()
        period.select_option("three_months")
        expect(rows).to_have_count(2)
        if archive:
            expect(rows.first).to_contain_text("109,417,000,000")
            expect(rows.last).to_contain_text("92,279,000,000")
            index = "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm"
            expect(rows.last.locator("a")).to_have_attribute("href",index)
            if width==1440 and "--capture" in sys.argv:
                box.screenshot(path=sys.argv[sys.argv.index("--capture")+1])
            date.fill("2026-10-28")
            expect(rows.last).to_contain_text("No eligible receipt")
            expect(rows.last.locator("a")).to_have_count(0)
            expect(rows.last).not_to_contain_text("2026-10-28")
            date.fill("2026-10-29")
            box.get_by_label("Basic weighted shares").check()
            expect(rows).to_have_count(4)
            with page.expect_download() as download:
                save.click()
            with open(download.value.path(),encoding="utf-8-sig",newline="") as stream:
                records = list(csv.DictReader(stream))
            assert len(records)==4
            assert records[2]["url"]==index and records[2]["value"]=="92279000000"
            assert records[2]["start"]=="2026-07-01" and records[2]["end"]=="2026-09-30"
            assert records[3]["unit"]=="shares" and records[3]["value"]=="7426000000"
            assert all(r["filed_before"]=="2026-10-29" and len(r["snapshot_id"])==64 for r in records)
            period.select_option("year_to_date")
            expect(rows.first).to_contain_text("364,357,000,000")
            expect(rows.last).to_contain_text("No eligible receipt")
            period.select_option("annual")
            expect(rows).to_have_count(2)
            expect(rows.first.locator("a")).to_have_count(0)
            expect(rows.last).to_contain_text("331,839,000,000")
            date.fill("2026-11-04")
            expect(rows.first).to_contain_text("478,834,000,000")
            if width==1280:
                # Change just one receipt after rendering. Export must refresh
                # the rows and withhold the whole disputed accession.
                proof = page.evaluate("""() => {
                  const r=window.testIssuer.evidence.revenue;
                  const prior={...r};
                  r.filed="2026-07-01";
                  return prior;
                }""")
                assert proof["accession"]=="0001193125-26-323660" and proof["filed"]=="2026-07-29"
                with page.expect_download() as download:
                    save.click()
                with open(download.value.path(),encoding="utf-8-sig",newline="") as stream:
                    disputed = list(csv.DictReader(stream))
                assert len(disputed)==2 and disputed[0]["value"]=="478834000000"
                assert disputed[1]["status"]=="No eligible receipt"
                assert all(disputed[1][k]=="" for k in ("value","start","end","filed","accession","url"))
                date.fill("2026-07-02")
                expect(rows.last).to_contain_text("No eligible receipt")
                expect(box.locator("a")).to_have_count(0)
                expect(save).to_be_disabled()
                page.evaluate('proof => window.testIssuer.evidence.revenue=proof',proof)
                date.fill("2026-07-29")
                expect(save).to_be_disabled()
                date.fill("2026-07-30")
                expect(rows.last).to_contain_text("331,839,000,000")
                expect(save).to_be_enabled()
        else:
            # No quarterly source. The synthetic annual filing carries a valid
            # SEC-shaped receipt and becomes eligible on the following day.
            expect(rows.first).to_contain_text("No eligible receipt")
            expect(save).to_be_disabled()
            period.select_option("annual")
            date.fill("2026-11-01")
            expect(rows.first).to_contain_text("No eligible receipt")
            expect(save).to_be_disabled()
            expect(box.locator("a")).to_have_count(0)
            date.fill("2026-11-02")
            index = "https://www.sec.gov/Archives/edgar/data/320193/000032019326900001/0000320193-26-900001-index.htm"
            expect(rows.first.locator("a")).to_have_attribute("href",index)
            expect(rows.first).to_contain_text("2025-10-01")
            expect(rows.last).to_contain_text("No eligible receipt")
            with page.expect_download() as download:
                save.click()
            with open(download.value.path(),encoding="utf-8-sig",newline="") as stream:
                records = list(csv.DictReader(stream))
            assert len(records)==2
            assert records[0]["value"]=="120" and records[0]["url"]==index
            assert records[0]["start"]=="2025-10-01" and records[0]["end"]=="2026-09-30"
            assert records[0]["filed"]=="2026-11-01" and records[0]["filed_before"]=="2026-11-02"
            assert all(records[1][k]=="" for k in ("tag","start","end","filed","accession","url","value"))
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        query.fill("MSFT")
        expect(rows).to_have_count(1)
        expect(rows.first).not_to_contain_text("AAPL")
        query.fill("unmatched-fixture-code")
        expect(rows).to_have_count(0)
        expect(save).to_be_disabled()
        assert not page.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('unmatched-fixture-code')")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"archive" if archive else "fixture","selection, cutoff, provenance and isolation passed",flush=True)
    page.close()
    browser.close()
