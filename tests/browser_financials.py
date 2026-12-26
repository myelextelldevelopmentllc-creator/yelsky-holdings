"""Exercise Graphite from HTTP, first on generated fixtures and then on EDGAR."""
import csv
import json
import os
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, expect


def chart_accessions(db):
    """Positive browser controls require SEC-shaped keys on the disposable test DB."""
    for year in range(2021, 2027):
        db.execute("UPDATE financial_facts SET accession=? WHERE accession IN (?, ?)",
                   (f"0000320193-{year%100:02d}-900001", f"accession-{year}", f"fixture-{year}"))


def fixture(path):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from test_sec_market_caps import SecCapTests
    from research.database import import_companyfacts
    from research.report import build_report
    from research.screening import run_screens
    case = SecCapTests()
    case.setUp()
    try:
        db = case.db
        db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        # Exercise the full six-year, newest-first history emitted by annual_metrics.
        older = [{"start": f"{year-1}-10-01", "end": f"{year}-09-30", "val": 75 + (year-2021)*5,
                  "accn": f"fixture-{year}", "form": "10-K", "filed": f"{year}-11-01"}
                 for year in range(2021, 2025)]
        facts = {"cik": 320193, "facts": {"us-gaap": {"Revenues": {"units": {"USD": older}}}}}
        import_companyfacts(db, facts, case.meta(facts))
        chart_accessions(db)
        run_screens(db, Path("config/screens.json"), "2026-11-17", case.case.path / "screens.csv")
        result = build_report(db, path / "index.html", "2026-11-17", external_data=True)
        html = path / "index.html"
        csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-src https://mobility.portal.geops.io https://yelsky-connected.myel-extelldevelopmentllc.workers.dev; connect-src 'self' https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev wss://ws.finnhub.io https://finnhub.io/api/v1/ https://yelsky-connected.myel-extelldevelopmentllc.workers.dev; base-uri 'none'; form-action 'none'"
        html.write_text(html.read_text().replace("<head>", f'<head><meta http-equiv="Content-Security-Policy" content="{csp}">'))
        (path / "refresh.json").write_text(json.dumps({"build_commit": result["build_commit"]}))
    finally:
        case.tearDown()


def check_plots(page):
    from datetime import date, timedelta
    expect(page.locator("#gp-plot svg")).to_be_visible()
    dates = [f"{year}-09-30" for year in range(2021, 2027)]
    expect(page.locator("#gp-history tbody tr td:first-child")).to_have_text(dates[:0:-1])
    expect(page.locator("#gp-plot output strong")).to_have_text(dates[-1])
    expect(page.locator("#gp-plot output b")).to_have_text("120")
    with page.expect_download() as download:
        page.locator("#gp-output").click()
    with open(download.value.path(), encoding="utf-8-sig") as stream:
        years = list(csv.DictReader(stream))
    assert [item["label"] for item in years] == dates
    assert [float(item["value"]) for item in years] == [75, 80, 85, 90, 100, 120]
    print("GP fiscal summary, latest observation and six-year chronological export passed")

    # Intercept only the public aggregate during the synthetic GP exercise.
    endpoint = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series"
    calls = []
    def rates(route):
        calls.append(route.request.url)
        assert route.request.method == "GET"
        assert not {"cookie", "authorization", "referer"}.intersection(route.request.headers)
        series = {key: [["2025-01-02", i], ["2025-01-03", i+1]]
                  for i, key in enumerate(("t3m", "t2y", "t10y", "t30y"))}
        series["t3m"].append(["2025-01-06", 9])
        route.fulfill(status=503 if len(calls) == 2 else 200,
                      headers={"Access-Control-Allow-Origin": "*"},
                      json={"series": series, "checked": "2025-01-06T17:00:00Z"})
    page.route(endpoint, rates)
    page.locator("#gp-mode").select_option("Sovereign curve")
    expect(page.locator("#gp-curve-date")).to_have_value("2025-01-03")
    expect(page.locator("#gp-source a")).to_have_count(4)
    expect(page.locator("#gp-source")).to_contain_text("refresh overdue")
    page.locator("#gp-curve-date").select_option("2025-01-02")
    with page.expect_download() as download:
        page.locator("#gp-output").click()
    with open(download.value.path(), encoding="utf-8-sig") as stream:
        rates_csv = list(csv.DictReader(stream))
    assert [r["series"] for r in rates_csv] == ["DGS3MO", "DGS2", "DGS10", "DGS30"]
    assert [float(r["yield_pct_per_annum"]) for r in rates_csv] == [0, 1, 2, 3]
    assert all(r["observed"] == "2025-01-02" and r["source"].endswith("/"+r["series"]) for r in rates_csv)
    page.locator("#gp-curve-refresh").click()
    expect(page.locator("#gp-source")).to_contain_text("Rates unavailable")
    expect(page.locator("#gp-output")).to_be_disabled()
    expect(page.locator("#gp-plot svg")).to_have_count(0)
    expect(page.locator("#gp-source a")).to_have_count(0)
    page.locator("#gp-curve-refresh").click()
    expect(page.locator("#gp-curve-date")).to_have_value("2025-01-03")
    assert calls == [endpoint]*3
    page.unroute(endpoint, rates)
    print("GP Treasury common dates, source links, CSV, outage and recovery passed")

    # Explicit provider handoff, with no transfer of uploaded or raw market data.
    board = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/board?*"
    requests = []
    def chart(route):
        requests.append(route.request.url)
        route.fulfill(content_type="text/html", body="<p>Test chart</p>")
    page.route(board, chart)
    page.locator("#gp-mode").select_option("Candles")
    handoff = page.locator("#gp-provider-chart")
    expect(handoff).to_contain_text("AAPL")
    expect(page.locator("#gp-output")).to_be_disabled()
    assert not requests
    page.locator("#gp-expand").click()
    handoff.click()
    frame = page.locator("#market-board iframe")
    expect(frame).to_be_visible()
    expect(frame.content_frame.locator("p")).to_have_text("Test chart")
    assert len(requests) == 1 and requests[0].endswith("view=chart&symbol=NASDAQ%3AAAPL"), requests
    page.locator("#graphite-functions").get_by_text("Charts", exact=True).click()
    expect(page.locator("#gp-expand")).to_have_attribute("aria-pressed", "false")
    page.unroute(board, chart)
    print("GP opt-in chart handoff without OHLCV or local export passed")

    def upload(kind, data):
        page.locator("#gp-" + kind).set_input_files({"name":kind+".csv","mimeType":"text/csv","buffer":data.encode()})
        expect(page.locator("#gp-load")).to_contain_text(kind+".csv")
    series = "date,open,high,low,close,volume\n" + "\n".join(
        f"{date(2026, 1, 1) + timedelta(days=i)},10,14,9,{10+i%4},1000" for i in range(45))
    upload("price", series)
    expect(page.locator("#gp-provider-chart")).to_have_count(0)
    upload("benchmark", series)
    upload("curve", "date,months,yield_pct\n2026-01-01,3,2.75\n2026-01-01,120,4")
    expect(page.locator("#gp-curve-origin")).to_have_value("private")
    expect(page.locator("#gp-source")).to_contain_text("curve.csv")
    page.locator("#gp-curve-origin").select_option("public")
    expect(page.locator("#gp-source")).to_contain_text("2025-01-03")
    page.locator("#gp-curve-origin").select_option("private")
    expect(page.locator("#gp-source")).to_contain_text("curve.csv")
    mode = page.locator("#gp-mode")
    assert mode.locator("option").count() == 14
    for view in ("Financials","Candles","OHLC","Line","Area","Volume","Relative","Sovereign curve",
                 "Sector","Correlation","Drawdown"):
        mode.select_option(view)
        expect(page.locator("#gp-plot svg")).to_have_attribute("aria-label", view+" · equally spaced observations")
    mode.select_option("Factors")
    expect(page.locator("#gp-source")).to_contain_text("quality factor peer percentiles")
    mode.select_option("Candles")
    page.locator("#gp-interval").select_option("week")
    slider = page.locator("#gp-plot input")
    before = slider.input_value()
    slider.press("ArrowLeft")
    assert int(before) - 1 == int(slider.input_value())
    with page.expect_download() as export:
        page.locator("#gp-output").click()
    with open(export.value.path()) as file:
        bars = list(csv.DictReader(file))
    assert bars[0]["volume"] == "4000" and bars[-1]["label"] == "2026-02-14"
    print("GP price, fundamental, curve, sector, relative, correlation, weekly keyboard inspection and CSV passed")


def test_atlas_and_risk(page):
    functions = page.locator("#graphite-functions")
    functions.get_by_text("Map", exact=True).click()
    assert page.locator("#atlas-map path").count() > 160
    layer = page.locator("#atlas-layer")
    assert layer.locator("option").count() == 10
    for view,total in [("Maritime",1081),("Aviation",893),("Terrain",15),("Asset ledger",1989)]:
        layer.select_option(view)
        expect(page.locator("#atlas-coverage")).to_contain_text(str(total)+" records")
        assert page.locator("#atlas-map circle").count() == total
    layer.select_option("Globe")
    assert 0 < page.locator("#atlas-map circle").count() < 1989
    page.locator("#atlas-query").fill("unmatched-asset")
    expect(page.locator("#atlas-coverage")).to_contain_text("0 records")
    page.locator("#atlas-query").fill("")
    observations = ("kind,name,longitude,latitude,date,known,destination_lon,destination_lat\n"
                    "trade,route,170,2,2026-11-01,2026-11-15,-170,6\n"
                    "commodity,site,33,2,2026-11-02,2026-11-03,,\n"
                    "commodity,site,34,3,2026-11-05,2026-11-07,,")
    page.locator("#atlas-input").set_input_files({"name":"fixture.csv","mimeType":"text/csv","buffer":observations.encode()})
    expect(page.locator("#atlas-import-result")).to_contain_text("3 observations")
    layer.select_option("Commodities")
    assert page.locator("#atlas-map circle").count() == 1
    layer.select_option("History")
    assert page.locator("#atlas-map circle").count() == 3
    layer.select_option("Trade flows")
    assert page.locator("#atlas-map rect").count() == 1
    page.locator("#atlas-through").fill("2026-11-14")
    expect(page.locator("#atlas-coverage")).to_contain_text("0 records")
    layer.select_option("History")
    with page.expect_download() as export:
        page.locator("#atlas-export").click()
    with open(export.value.path()) as file:
        assert [r["name"] for r in csv.DictReader(file)] == ["site", "site"]
    layer.select_option("World")
    page.locator("#atlas-place").select_option("CAN")
    expect(page.locator("#atlas-detail")).to_contain_text("Canada")
    page.locator("#atlas-macro").click()
    page.locator("#global-economy details:has(#economy-import) > summary").click()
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
    layer.select_option("Choropleth")
    expect(page.locator("#atlas-coverage")).to_contain_text("WDI linear scale")
    assert page.locator("#atlas-map path.reported").count() == 1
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
    functions.get_by_text("Charts", exact=True).click()
    for view in ("Allocation", "Economics"):
        page.locator("#gp-mode").select_option(view)
        expect(page.locator("#gp-plot svg")).to_have_attribute("aria-label", view+" · equally spaced observations")
    functions.get_by_text("Portfolio", exact=True).click()
    page.locator("#risk-rebuild").click()
    expect(page.locator("#risk-table")).to_contain_text("No open positions")
    print("Atlas selection and zero/missing, Macro handoff, frozen risk, ledger rebuild and export passed")


def check_brief_charts(browser, url):
    for width in (1280, 1440, 1920, 2560, 3440):
        page = browser.new_page(viewport={"width":width,"height":960}, service_workers="block")
        page.set_default_timeout(10000)
        errors, requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        def board(route):
            requests.append(route.request.url)
            route.fulfill(content_type="text/html", body="<p>Fixture chart</p>")
        host = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/board?"
        page.route(host+"*", board)
        page.goto(url)
        expect(page.locator("#monitor-body button").first).to_be_visible()
        drawer = page.locator("#drawer-content")
        frame = page.locator("#market-board iframe")
        # The synthetic listing in test_research gives MSFT exchange code N.
        listings = (("NASDAQ","AAPL"),("NYSE","MSFT"))
        for index, (venue,ticker) in enumerate(listings):
            # Trigger the same company brief as the search suggestion, even
            # where the Graphite command bar replaces the legacy search input.
            page.locator("#global-search").evaluate("""(input,ticker)=>{
                input.value=ticker;
                input.dispatchEvent(new Event("input"));
                document.querySelector("#global-suggestion-0").click();
            }""", ticker)
            chart = drawer.locator("#brief-market-chart")
            expect(chart).to_be_visible()
            expect(chart).to_contain_text(venue+":"+ticker)
            expect(drawer).to_contain_text("TradingView · delayed")
            expect(drawer.locator(".company-price-history input[type=file]")).to_have_count(1)
            assert len(requests) == index, requests
            assert chart.evaluate("el => el.getBoundingClientRect().right <= innerWidth")
            chart.click()
            expect(page.locator("#overlay")).to_have_attribute("aria-hidden","true")
            expect(frame.content_frame.locator("p")).to_have_text("Fixture chart")
            assert len(requests) == index+1 and requests[-1] == host+"view=chart&symbol="+venue+"%3A"+ticker
            expect(page.locator("#terminal-selected")).to_contain_text(ticker)
            page.locator("#market-board > summary").click()
            expect(frame).to_have_count(0)
        assert not errors, errors
        page.close()
        print(width, "Issuer brief chart consent, private import and symbol switch passed", flush=True)


def check(url, real):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (1440, 390):
            page = browser.new_page(viewport={"width": width, "height": 930}, accept_downloads=True)
            errors = []
            from time import monotonic
            started = monotonic()
            page.on("pageerror", lambda error: errors.append(str(error)))
            assert page.goto(url, timeout=90000).status == 200
            try:
                # Match the production CSP. Playwright wait_for_function uses eval in the page.
                page.locator("#issuer-monitor:not([hidden]), #report-load-status[role=alert]").first.wait_for(
                    state="visible", timeout=180000)
                expect(page.locator("#monitor-body button").first).to_be_visible(timeout=30000)
                assert page.locator("html").evaluate("el => el.scrollWidth <= innerWidth")
                manifest = page.request.get(url.rstrip("/") + "/refresh.json").json()
                if real:
                    print(width, "monitor ready and manifest retrieved in seconds", round(monotonic()-started,2))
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
                if real and row["filed"] == "2026-10-28":
                    expect(page.locator("#terminal-filing")).to_contain_text("2026-10-28 / 2026-09-30")
                    expect(page.locator("#terminal-filing")).to_contain_text("7,426,194,552")
                    print(width, "MSFT filing date, period, common shares and source verified")
                page.locator("#graphite-functions").get_by_text("Charts").click()
                expect(page.locator("#terminal-chart")).not_to_be_empty(timeout=30000)
                if not real:
                    check_plots(page)
                page.locator("#graphite-functions").get_by_text("Scan").click()
                page.get_by_role("button", name="Run scan", exact=True).click()
                if real:
                    with page.expect_download() as scan:
                        page.locator("#export-scan").click()
                    with open(scan.value.path(), encoding="utf-8-sig") as stream:
                        scanned = list(csv.DictReader(stream))
                    assert scanned and all(len(r)==29 and len(r["CIK"])==10 and
                        r["Market cap status"]=="no_quote_feed" and r["Financial cutoff"]==manifest["as_of"] and
                        r["Market cap USD"]==r["Daily close USD"]==r["Market cap date"]=="" for r in scanned)
                    print(width, len(scanned), "scan rows with identity, missing quote and 29-column export verified")
                    assert page.locator("#gp-mode option").count()==14
                    page.locator("#graphite-functions").get_by_text("Map", exact=True).click()
                    assert page.locator("#atlas-layer option").count()==10
                    page.locator("#atlas-layer").select_option("Maritime")
                    expect(page.locator("#atlas-coverage")).to_contain_text("1081 records")
                    page.locator("#graphite-functions").get_by_text("Portfolio", exact=True).click()
                    expect(page.locator("#risk-table")).to_contain_text("No open positions")
                    print(width, "Atlas ports, risk view and chart controls verified")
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
        if not real and url.startswith('http://127.0.0.1:'):
            check_brief_charts(browser, url)
            from browser_filing_digest import check_filing_digest
            check_filing_digest(browser, url)
        browser.close()


if __name__ == "__main__":
    if sys.argv[1] == "--fixture":
        fixture(Path(sys.argv[2]))
    else:
        check(sys.argv[1], "--real" in sys.argv)
