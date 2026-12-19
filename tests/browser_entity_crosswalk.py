"""Exercise current SEC association groups on loopback. --archive uses saved public data."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Use a loopback SEC report")
archive = "--archive" in sys.argv

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280, 1440, 1920, 2560, 3440):
        p = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
        errors, requests = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        p.goto(url+"#identity", wait_until="domcontentloaded")
        panel = p.locator("#entity-crosswalk")
        expect(panel).to_be_visible(timeout=80000)
        expect(panel.locator("input[type=file]")).to_have_count(0)
        search = panel.get_by_label("Crosswalk search")
        venue = panel.get_by_label("Venue code")
        sic = panel.get_by_label("SIC prefix")
        mode = panel.get_by_label("Issuer group")
        export = panel.get_by_text("Export crosswalk JSON")
        p.on("request", lambda req: requests.append(req.url))
        expect(panel).to_contain_text("4471 of 4471 CIKs" if archive else "2 of 2 CIKs")
        if archive:
            panel.get_by_text("Next groups").click()
            expect(panel).to_contain_text("Groups 9–16")
            mode.select_option("multiple")
            expect(panel).to_contain_text("Groups 1–8")
        else:
            mode.select_option("missing")
            expect(panel).to_contain_text("MSFT")
            expect(panel).not_to_contain_text("AAPL")
            mode.select_option("all")
        panel.get_by_label("Match by", exact=True).select_option("ticker")
        search.fill("goog" if archive else "aapl")
        sic.fill("737" if archive else "35")
        venue.select_option("NASDAQ")
        cik = "0001652044" if archive else "0000320193"
        expect(panel.locator("tbody tr")).to_have_count(4 if archive else 1)
        expect(panel.locator("tbody a").first).to_have_attribute("href", "https://www.sec.gov/edgar/browse/?CIK="+cik)
        expect(panel.locator("tbody a").first).to_have_attribute("rel", "noopener noreferrer")
        if archive:
            expect(panel.locator("tbody tr").nth(1)).to_contain_text("GOOGL")
            expect(panel.locator("tbody tr").last).to_contain_text("Same CIK")
        with p.expect_download() as event:
            export.click()
        record = json.loads(Path(event.value.path()).read_text())
        assert len(record["snapshotId"]) == 64 and record["selected"] == 1
        assert record["related"] == (3 if archive else 0)
        assert len(record["issuers"]) == 1 and record["issuers"][0]["cik"] == cik
        if archive:
            assert [item["ticker"] for item in record["issuers"][0]["listings"]] == ["GOOG","GOOGL","GOOGM","GOOGN"]
        assert set(record["issuers"][0]["listings"][0]) == {"ticker","venue","name","sic","matched"}
        venue.select_option("N")
        expect(export).to_be_disabled()
        expect(panel.locator("a")).to_have_count(0)
        panel.get_by_text("Reset crosswalk").click()
        search.fill("789019")
        expect(panel).to_contain_text("MSFT")
        expect(panel).not_to_contain_text(cik)
        search.fill("microsoFt")
        expect(panel).to_contain_text("0000789019")
        sic.fill("12345")
        expect(export).to_be_disabled()
        expect(panel.locator("table")).to_have_count(0)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not requests and not errors, (requests, errors)
        print(width, "archive" if archive else "fixture", "CIK groups, disambiguation, export and reset passed", flush=True)
        p.close()
    browser.close()
