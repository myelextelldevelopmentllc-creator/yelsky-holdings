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


def test_atlas_and_risk(page):
    functions = page.locator("#graphite-functions")
    functions.get_by_text("Map", exact=True).click()
    assert page.locator("#atlas-map path").count() > 160
    page.locator("#atlas-place").select_option("CAN")
    expect(page.locator("#atlas-detail")).to_contain_text("Canada")
    page.locator("#atlas-macro").click()
    page.locator("#global-economy summary").click()
    page.locator("#economy-rights").check()
    rows = [{"countryiso3code": code, "country":{"value": code}, "date":"2025",
             "value":value, "indicator":{"id":"NY.GDP.MKTP.KD.ZG"}}
            for code, value in [("CAN",0), ("USA",None)]]
    payload = [{"sourceid":"2", "lastupdated":"2026-11-01","page":1,"pages":1,"total":2}, rows]
    page.locator("#economy-import").set_input_files({"name":"example.json","mimeType":"application/json",
                                                     "buffer": json.dumps(payload).encode()})
    expect(page.locator("#economy-status")).to_contain_text("Imported 2")
    page.locator("#economy-country-a").select_option("CAN")
    functions.get_by_text("Map", exact=True).click()
    expect(page.locator("#atlas-detail")).to_contain_text(" · 0 · ")
    page.locator("#atlas-place").select_option("USA")
    expect(page.locator("#atlas-detail")).to_contain_text("Missing")
    page.locator("#atlas-macro").click()
    expect(page.locator("#economy-country-a")).to_have_value("USA")
    trades = [{"quantity":1,"fee":0,"side":"deposit","price":1000},
              {"quantity":5,"fee":0,"side":"buy","key":"0000320193:NASDAQ:AAPL","price":100}]
    page.evaluate("v=>localStorage.setItem('yelsky.terminal.ledger',JSON.stringify(v))", trades)
    functions.get_by_text("Portfolio", exact=True).click()
    expect(page.locator("#risk-table")).to_contain_text("paper cost")
    expect(page.locator("#risk-table h2")).to_contain_text("$900")
    page.locator("#risk-table button").click()
    page.evaluate("localStorage.removeItem('yelsky.terminal.ledger')")
    functions.get_by_text("Portfolio", exact=True).click()
    expect(page.locator("#risk-table h2")).to_contain_text("$900")
    with page.expect_download() as export:
        page.locator("#risk-output").click()
    with open(export.value.path()) as file:
        first, cash = list(csv.DictReader(file))
    assert float(first["scenario_usd"]) == 400 and float(cash["scenario_usd"]) == 500
    page.locator("#risk-rebuild").click()
    expect(page.locator("#risk-table")).to_contain_text("No open positions")
    print("Atlas selection and zero/missing, Macro handoff, frozen risk, ledger rebuild and export passed")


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
                if not real:
                    test_atlas_and_risk(page)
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
