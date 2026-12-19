"""Exercise Graphite from HTTP, first on generated fixtures and then on EDGAR."""
import csv
import json
import os
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect


def fixture(path):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from test_sec_market_caps import SecCapTests
    from research.report import build_report
    from research.screening import run_screens
    case = SecCapTests()
    case.setUp()
    try:
        db = case.db
        db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        run_screens(db, Path("config/screens.json"), "2026-11-17", case.case.path / "screens.csv")
        result = build_report(db, path / "index.html", "2026-11-17", external_data=True)
        (path / "refresh.json").write_text(json.dumps({"build_commit": result["build_commit"]}))
    finally:
        case.tearDown()


def check(url, real):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (1440, 390):
            page = browser.new_page(viewport={"width": width, "height": 930}, accept_downloads=True)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            assert page.goto(url, timeout=90000).status == 200
            try:
                page.wait_for_function("""window.yelskyReportReady ||
                    document.getElementById('report-load-status')?.getAttribute('role')==='alert'""",
                                       timeout=180000)
                assert page.evaluate("window.yelskyReportReady === true"), page.locator("#report-load-status").inner_text()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                manifest = page.evaluate("async () => (await fetch('/refresh.json')).json()")
                if real:
                    assert manifest["build_commit"] == os.environ["GITHUB_SHA"]
                    assert manifest["release_policy"] == "sec_issuers_v1" and manifest["sec_issuers"] >= 3000
                    print(width, manifest["as_of"], manifest["latest"], manifest["sec_issuers"], flush=True)
                if os.getenv("VIEW_DIR"):
                    page.screenshot(path=os.environ["VIEW_DIR"] + f"/monitor-{width}.png")
                symbol = "MSFT" if real else "AAPL"
                page.locator("#monitor-search").fill(symbol)
                with page.expect_download() as download:
                    page.locator("#monitor-export").click()
                with open(download.value.path()) as stream:
                    row = next(csv.DictReader(stream))
                assert row["ticker"] == symbol and row["revenue_usd"] and row["reported_shares"], row
                if real and "2026-10-29" <= manifest["as_of"] < "2027-01-01":
                    assert float(row["reported_shares"]) == 7426194552 and row["observed"] == "2026-10-22", row
                    assert row["filed"] == "2026-10-28" and row["share_filing"].endswith("0001193125-26-436133-index.htm")
                page.locator("#monitor-body button").first.click()
                expect(page.locator("#terminal-selected")).to_contain_text(symbol)
                link = page.locator("#terminal-filing a").first
                expect(link).to_have_attribute("href", row["share_filing"])
                expect(link).to_be_visible()
                page.locator("#graphite-functions").get_by_text("Charts").click()
                expect(page.locator("#terminal-chart")).not_to_be_empty(timeout=30000)
                page.locator("#graphite-functions").get_by_text("Scan").click()
                page.get_by_role("button", name="Run scan", exact=True).click()
                page.locator("#graphite-functions").get_by_text("Monitor").click()
                page.locator("#monitor-search").fill("AAPL" if real else "MSFT")
                page.locator("#monitor-body button").first.click()
                assert row["share_filing"] not in page.locator("#terminal-filing").inner_html()
                assert not errors, errors
                print(width, "Monitor, export, SEC index, chart, scan and issuer switch passed", flush=True)
            finally:
                if errors:
                    print(errors[:2])
                page.close()
        browser.close()


if __name__ == "__main__":
    if sys.argv[1] == "--fixture":
        fixture(Path(sys.argv[2]))
    else:
        check(sys.argv[1], "--real" in sys.argv)
