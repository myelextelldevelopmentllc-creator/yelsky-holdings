"""Deterministic checks on loopback Graphite. --archive leaves the SEC data intact."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Loopback report required")
archive = "--archive" in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width":width, "height":960}, service_workers="block")
        page.set_default_timeout(25000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#universe", wait_until="domcontentloaded")
        panel = page.locator("#issuer-checks")
        panel.locator("summary").click(timeout=60000)
        expect(panel.locator('input[type="file"]')).to_have_count(0)
        issuer = panel.get_by_label("Published issuer", exact=True)
        cutoff = panel.get_by_label("Filings before", exact=True)
        role = panel.get_by_label("Specialist", exact=True)
        submit = panel.get_by_text("Run issuer checks",exact=True)
        original = cutoff.input_value()
        symbol = "MSFT" if archive else "AAPL"
        issuer.fill(symbol)
        panel.get_by_label("Cost shock").select_option("5")
        expect(panel.locator("table")).to_have_count(0)
        submit.click()
        rows = panel.locator("table").first.locator("tbody tr")
        expect(rows).to_have_count(9)
        expect(rows.first).to_contain_text("7,426,194,552" if archive else "100")
        accession = "0001193125-26-436133" if archive else "0000320193-26-000001"
        cik = "789019" if archive else "320193"
        link = f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-','')}/{accession}-index.htm"
        expect(panel.locator("a")).to_have_attribute("href",link)
        if archive:
            for i, value in [(1,"402,940,000"),(2,"46.7808"),(3,"38,885,000,000"),
                             (4,"149,918,300,000"),(5,"49,186,000,000"),(7,"2026-12-09"),(8,"66,987,000,000")]:
                expect(rows.nth(i)).to_contain_text(value)
        else:
            # Fixture includes both annual receipts for this period, 20 / 120.
            expect(rows.nth(2)).to_contain_text("16.6667")
            expect(rows.nth(2)).to_contain_text("Calculated")
        rows.nth(4).get_by_role("button").click()
        expect(panel).to_contain_text("5% rise")
        expect(panel).to_contain_text("location exposures unavailable")
        with page.expect_download() as download:
            panel.get_by_text("Export checks and SEC inputs").click()
        report = json.loads(Path(download.value.path()).read_text())
        assert report["checks"][0]["inputs"][0]["url"] == link and len(report["checks"]) == 9
        assert report["ticker"] == symbol and len(report["snapshot"]) == 64 and report["costShockPercent"] == 5
        assert report["before"] == original and report["runAtUTC"].endswith("Z")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        cutoff.fill("2026-10-28" if archive else "2026-11-01")
        expect(panel.locator("table")).to_have_count(0)
        expect(panel.locator("a")).to_have_count(0)
        role.select_option("quant")
        submit.click()
        expect(rows).to_have_count(1)
        if archive:
            # The annual operating margin predates the Oct 28 share filing.
            expect(rows.first).to_contain_text("46.7808")
            cutoff.fill("2026-07-29")
            submit.click()
        expect(rows.first).to_contain_text("Missing or ineligible")
        if archive:
            cutoff.fill("2026-10-28")
        role.select_option("equity")
        submit.click()
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("Unavailable")
        expect(panel.locator("a")).to_have_count(0)
        cutoff.fill(original)
        issuer.fill("NOT-A-TICKER")
        submit.click()
        expect(panel).to_contain_text("exact published ticker")
        expect(panel.get_by_text("Export checks and SEC inputs")).to_have_count(0)
        if archive:
            issuer.fill("JPM")
            role.select_option("banking")
            submit.click()
            expect(rows.first).to_contain_text("8.1909")
            issuer.fill("SAH")
            role.select_option("audit")
            submit.click()
            expect(rows.first).to_contain_text("Withheld")
            expect(panel.locator("table").last).to_contain_text("-149,900,000")
        issuer.fill(symbol+", "+cik+",UNKNOWN-TEST")
        role.select_option("all")
        submit.click()
        expect(panel).to_contain_text("1 distinct listing · 2 skipped")
        expect(panel).to_contain_text("Entry 2 · Duplicate listing.")
        expect(panel).to_contain_text("Entry 3 · Enter an exact published ticker or CIK.")
        expect(panel.locator("a").first).to_have_attribute("href",link)
        toggle = panel.get_by_role("button", name="Without results")
        toggle.click()
        expect(toggle).to_have_attribute("aria-pressed","true")
        expect(panel.get_by_role("button", name=symbol+" · Equity")).to_have_count(0)
        with page.expect_download() as batch:
            panel.get_by_text("Export all checks and skipped entries").click()
        saved = json.loads(Path(batch.value.path()).read_text())
        assert len(saved["records"]) == 1 and len(saved["records"][0]["checks"]) == 9
        assert [i["position"] for i in saved["skipped"]] == [2,3]
        assert "UNKNOWN-TEST" not in json.dumps(saved)
        toggle.click()
        expect(panel.get_by_role("button", name=symbol+" · Equity")).to_have_count(1)
        issuer.fill(symbol+",")
        expect(panel.locator("table")).to_have_count(0)
        submit.click()
        expect(panel).to_contain_text("Check for blank entries")
        expect(panel.get_by_text("Export all checks and skipped entries")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print(width,"archive" if archive else "fixture","checks, receipts, dates, local output and reset passed",flush=True)
        page.close()
    browser.close()
