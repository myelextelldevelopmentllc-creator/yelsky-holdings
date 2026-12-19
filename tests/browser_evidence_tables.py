"""Desktop extraction from a loopback report. --archive uses the Dec 19 SEC snapshot."""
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
    for width in (1280,1440,1920,2560,3440):
        page = browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        page.set_default_timeout(40000)
        errors = []
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.route("**/*",lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#brain",wait_until="domcontentloaded")
        box = page.locator("#evidence-tables")
        box.locator("summary").click(timeout=120000)
        query = box.get_by_label("Tickers or CIKs")
        rows = box.locator("tbody tr")
        save = box.get_by_text("Export SEC table",exact=True)
        period = box.get_by_label("Reporting basis")
        query.fill("AAPL, 320193, MSFT")
        expect(rows).to_have_count(10)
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
            date = box.get_by_label("Table filed before")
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
        else:
            # The generated annual fixture has non-SEC accession labels and no Q records.
            period.select_option("annual")
            expect(rows.first).to_contain_text("No eligible receipt")
            expect(save).to_be_disabled()
            expect(box.locator("a")).to_have_count(0)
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
