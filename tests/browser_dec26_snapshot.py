"""Independent checks against a local December SEC publication.

Run with the loopback URL and --archive PATH to the corresponding unpacked site.
The historical EQS contract is from f7fd571c. No external V8 CSV is assumed.
Use --faults separately to replay altered receipts in memory.
"""
import argparse
from collections import Counter
import csv
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re
import shutil

from playwright.sync_api import expect, sync_playwright


EQS = (
    "Ticker", "Name", "Exchange", "Score", "Rank", "Strategy", "Financial cutoff",
    "Snapshot", "Scan time UTC", "Revenue USD", "FCF USD", "Daily close USD",
    "Price date", "Scan criteria JSON", "Analyst review stage", "Selection indicators JSON",
    "Market cap source", "Market cap estimated", "CIK", "Market cap USD", "Market cap date",
    "Market cap status", "Research mode", "Saved quality score", "Saved quality rank",
    "Saved growth score", "Saved growth rank", "Saved value score", "Saved value rank",
)
MONITOR = (
    "cutoff", "ticker", "cik", "venue", "fiscal_end", "revenue_usd", "net_income_usd",
    "free_cash_flow_usd", "10q_filed", "reported_shares", "observed", "filed", "share_filing",
)
SIZES = [(1440, 900), (1280, 800), (1920, 1080), (2560, 1440), (3440, 1440), (320, 740), (390, 844)]
MSFT = "0001193125-26-436133"
INDEX = "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/" + MSFT + "-index.htm"


def number(value):
    return float(value) if value != "" else None


def sec_index(cik, accession):
    assert re.fullmatch(r"\d{10}-\d{2}-\d{6}", accession)
    folder = accession.replace("-", "")
    return f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{folder}/{accession}-index.htm"


def download(page, button, header):
    with page.expect_download() as event:
        page.locator(button).click()
    with event.value.path().open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        assert tuple(reader.fieldnames) == header, reader.fieldnames
        records = list(reader)
    assert all(None not in r and None not in r.values() for r in records)
    return records


def archive(root):
    manifest = json.loads((root / "refresh.json").read_text())
    cutoff = date.fromisoformat(manifest["as_of"])
    assert manifest["release_policy"] == "sec_issuers_v1" and manifest["market_prices"] is None
    assert all(date.fromisoformat(day) < cutoff for day in manifest["latest"].values())
    chunks = sorted((root / "index-data").glob("chunk-*.json"))
    rows = [r for path in chunks for r in json.loads(path.read_text())["rows"]]
    with (root / "index.csv").open(encoding="utf-8-sig", newline="") as stream:
        exported = list(csv.DictReader(stream))
    assert len(rows) == len(exported) == manifest["symbols"]
    assert len({r["cik"] for r in rows}) == manifest["sec_issuers"]
    assert len({(r["ticker"], r["exchange"], r["cik"]) for r in rows}) == len(rows)
    for r, raw in zip(rows, exported, strict=True):
        assert re.fullmatch(r"\d{10}", r["cik"])
        assert all(raw[k] == r[k] for k in ("ticker", "exchange", "cik")), r["ticker"]
        assert raw["issuer_name"] == r["name"]
        assert raw["fiscal_period_end"] == (r["period_end"] or "")
        assert all(r[k] is None for k in ("market_price", "market_cap_usd", "market_cap_date"))
        assert not any(raw[k] for k in ("daily_close_usd", "daily_close_date", "market_cap_usd", "market_cap_date"))
        for field in ("revenue", "free_cash_flow"):
            assert number(raw[field + "_usd"]) == r["metrics"].get(field), (r["ticker"], field)
        for name, result in r["screens"].items():
            assert number(raw[name + "_score"]) == result["score"], (r["ticker"], name)
            assert raw[name + "_reason"] == result["reason"]
        for receipt in r["evidence"].values():
            assert date.fromisoformat(r["period_end"]) <= date.fromisoformat(receipt["filed"]) < cutoff
        q = r["quarterly_filing"]
        if q["status"] == "available":
            assert q["form"] in ("10-Q", "10-Q/A")
            assert date.fromisoformat(q["period_end"]) <= date.fromisoformat(q["filed"]) < cutoff
            assert q["source_url"] == sec_index(r["cik"], q["accession"]) + "l"
            for fact in q["facts"]:
                assert fact["accession"] == q["accession"] and fact["filed"] == q["filed"]
                assert date.fromisoformat(fact["end"]) <= date.fromisoformat(fact["filed"])
        share = r["reported_shares"] or {}
        assert number(raw["reported_shares"]) == share.get("shares")
        assert raw["shares_observed_date"] == share.get("shares_date", "")
        assert raw["shares_filed_date"] == share.get("shares_filed", "")
        assert raw["share_filing_url"] == share.get("filing_url", "")
        if share:
            assert date.fromisoformat(share["shares_date"]) <= date.fromisoformat(share["shares_filed"]) < cutoff
            assert share["filing_url"] == sec_index(r["cik"], share["accession"])
    print("QA UTC", datetime.now(timezone.utc).isoformat(), "archive", root.name)
    for key in ("as_of", "latest", "source_commit", "build_commit", "snapshot_id", "symbols", "sec_issuers"):
        print(key, manifest[key])
    return manifest, rows


def cash(r):
    # A signed negative payment in the Dec 25 raw archive cannot be subtracted as an outlay.
    values = r["metrics"]
    if (values.get("capex") or 0) < 0:
        return None
    fcf = values.get("free_cash_flow")
    if fcf is not None:
        assert fcf == values["operating_cash"] - values["capex"]
    return fcf


def monitor(page, manifest, rows):
    page.locator("#monitor-sort").select_option("ticker")
    actual = download(page, "#monitor-export", MONITOR)
    for item, r in zip(actual, sorted(rows, key=lambda row: row["ticker"]), strict=True):
        shares = r["reported_shares"] or {}
        expected = (manifest["as_of"], r["ticker"], r["cik"], r["exchange"], r["period_end"] or "",
                    r["metrics"].get("revenue"), r["metrics"].get("net_income"), cash(r),
                    r["quarterly_filing"].get("filed", ""), shares.get("shares"),
                    shares.get("shares_date", ""), shares.get("shares_filed", ""), shares.get("filing_url", ""))
        for k in ("revenue_usd", "net_income_usd", "free_cash_flow_usd", "reported_shares"):
            item[k] = number(item[k])
        assert tuple(item.values()) == expected, (item, expected)
    print("Monitor", len(actual), "rows, raw FCF withheld",
          [r["ticker"] for r in rows if r["metrics"].get("free_cash_flow") != cash(r)], flush=True)


def scan(page, manifest, rows, strategy="quality", limit=50, query="", require_price=False):
    page.locator("#scan-strategy").select_option(strategy)
    page.locator("#scan-limit").fill(str(limit))
    page.locator("#scan-query").fill(query)
    page.locator("#scan-price").set_checked(require_price)
    expect(page.locator("#export-scan")).to_be_disabled()
    started = page.evaluate("Date.now()")
    page.get_by_role("button", name="Run scan", exact=True).click()
    ended = page.evaluate("Date.now()")
    eligible = [r for r in rows if r["screens"][strategy]["score"] is not None]
    assert len(eligible) == manifest["screened_counts"][strategy]
    matches = [r for r in eligible if query in (r["ticker"] + " " + r["name"]).upper() and not require_price]
    ranked = sorted(matches, key=lambda r: (-r["screens"][strategy]["score"], r["ticker"], r["exchange"]))[:limit]
    expect(page.locator("#scan-metadata")).to_contain_text(f"{len(rows):,} candidates evaluated · {len(matches):,} matches")
    rejected = Counter(r["screens"][strategy]["reason"] for r in rows if r["screens"][strategy]["score"] is None)
    if query or require_price:
        rejected["company_filter" if query else "dated_price_required"] = len(eligible) - len(matches)
    counts = page.locator("#scan-exclusions strong").all_text_contents()
    assert sorted(int(n.replace(",", "")) for n in counts) == sorted(rejected.values())
    keys = page.locator("#rows .row-star").evaluate_all("buttons => buttons.map(b => b.dataset.security)")
    assert keys == [f"{r['cik']}:{r['exchange']}:{r['ticker']}" for r in ranked[:25]]
    records = download(page, "#export-scan", EQS)
    config = dict(indicators={}, strategy=strategy, minScore=0, limit=limit, query=query, sic="",
                  minRevenue=None, minFcf=None, minMargin=None, maxLeverage=None, minPrice=None, maxPrice=None,
                  excludeEstimatedCaps=False, positiveFcf=False, positiveTrailingFcf=False,
                  requirePrice=require_price, watchlist=False, weights=None)
    for rank, (item, r) in enumerate(zip(records, ranked, strict=True), 1):
        stamp = item["Scan time UTC"]
        assert stamp.endswith("Z") and stamp == records[0]["Scan time UTC"]
        assert started <= round(datetime.fromisoformat(stamp).timestamp() * 1000) <= ended
        for key in ("Score", "Rank", "Revenue USD", "FCF USD", *EQS[-6:]):
            item[key] = number(item[key])
        for key in ("Scan criteria JSON", "Selection indicators JSON"):
            item[key] = json.loads(item[key])
        indicators = dict(r["selection"]["values"])
        if (r["metrics"].get("capex") or 0) < 0:
            indicators.update(fcf=None, fcf_consistency=None)
        saved = [r["screens"][s].get(k) for s in ("quality", "growth", "value") for k in ("score", "rank")]
        expected = (r["ticker"], r["name"], r["exchange"], r["screens"][strategy]["score"], rank, strategy,
                    manifest["as_of"], manifest["snapshot_id"], stamp, r["metrics"].get("revenue"), cash(r),
                    "", "", config, "pending", indicators, "", "", r["cik"], "", "", "no_quote_feed",
                    "saved_rankings", *saved)
        for key, value in zip(EQS, expected, strict=True):
            assert item[key] == value, (r["ticker"], key, item[key], value)
    criteria = query or ("dated price required" if require_price else "all")
    print(strategy, criteria, len(records), "of", len(matches), "matches verified across 29 columns", flush=True)


def search(page, text):
    page.keyboard.press("Control+k")
    field = page.locator("#terminal-command-query")
    expect(field).to_be_focused()
    field.fill(text)
    return field


def command(page, text):
    field = search(page, text)
    expect(page.locator("#terminal-command-results [aria-selected=true]")).to_have_count(1)
    field.press("Enter")
    expect(page.locator("#terminal-command")).to_be_hidden()
    expect(page.locator("#main-content")).to_be_focused()


def filing(page, row):
    host = page.locator("#terminal-filing")
    expect(host).to_be_visible()
    expect(host.locator("h2").first).to_contain_text(row["ticker"] + " ·")
    share = row["reported_shares"]
    quarter = row["quarterly_filing"]
    links = (
        ("Open share-count filing index", share and share["filing_url"]),
        ("Open complete original 10-Q", quarter.get("source_url")),
    )
    for name, href in links:
        link = host.get_by_role("link", name=re.compile(name))
        if href:
            expect(link).to_have_attribute("href", href)
            expect(link).to_have_attribute("rel", "noopener noreferrer")
        else:
            expect(link).to_have_count(0)
    if row["ticker"] == "MSFT":
        assert share["filing_url"] == INDEX
        assert quarter["source_url"] == INDEX + "l"
        for fact in ("7,426,194,552", "2026-10-22 / 2026-10-28", "10-Q · " + MSFT,
                     "2026-10-28 / 2026-09-30"):
            expect(host).to_contain_text(fact)
        expect(host).not_to_contain_text("Estimated market cap")
    else:
        assert MSFT not in host.inner_html()
        expect(host).not_to_contain_text("7,426,194,552")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def navigate(page, rows):
    by_ticker = {row["ticker"]: row for row in rows}
    search_box = page.locator("#monitor-search")
    search_box.fill("MSFT")
    search_box.press("Enter")
    filing(page, by_ticker["MSFT"])
    page.locator("#shell-research-group").select_option("A")
    page.locator("#shell-inspect").click()
    group = page.locator("#shell-inspector-group")
    group.select_option("A")
    evidence = page.locator("#shell-evidence")
    expect(evidence).to_contain_text("0000789019")
    shelf = page.locator("#shell-navigation summary")
    shelf.press("Enter")
    page.locator("#shell-pin-company").press("Enter")
    page.locator("#shell-pin-function").press("Enter")
    expect(page.locator("#shell-pins li")).to_have_count(2)
    shelf.press("Enter")

    # The two Apple sources use different accessions. Back/forward must restore both.
    command(page, "CIK 320193 FA")
    apple = by_ticker["AAPL"]
    assert apple["reported_shares"]["accession"] != apple["quarterly_filing"]["accession"]
    filing(page, apple)
    expect(evidence).to_contain_text("0000320193")
    page.go_back()
    filing(page, by_ticker["MSFT"])
    expect(evidence).to_contain_text("0000789019")
    page.go_forward()
    filing(page, apple)
    expect(evidence).to_contain_text("0000320193")
    # Independent restores the MSFT inspection from before joining A.
    group.select_option("")
    expect(evidence).to_contain_text("0000789019")

    # No choice on a mismatched venue or an ambiguous issuer until the user selects a class.
    field = search(page, "MSFT@N FA")
    expect(page.locator("#terminal-command-results")).to_contain_text("No matching")
    assert field.get_attribute("aria-activedescendant") is None
    field.press("Enter")
    expect(field).to_be_focused()
    field.press("Escape")
    expect(page.locator("#terminal-command-open")).to_be_focused()
    field = search(page, "CIK 1652044 FA")
    expect(page.locator("#shell-command-status")).to_contain_text("Multiple exact")
    assert field.get_attribute("aria-activedescendant") is None
    field.press("Enter")
    expect(field).to_be_focused()
    field.press("ArrowDown")
    current = page.locator("#terminal-command-results [aria-selected=true]")
    expect(current).to_have_attribute("id", field.get_attribute("aria-activedescendant"))
    expect(current).to_contain_text("GOOG ·")
    field.press("Enter")
    filing(page, by_ticker["GOOG"])  # No DEI count, valid quarterly link.
    expect(evidence).to_contain_text("0000789019")
    command(page, "VMAR FA")  # DEI count with no quarterly filing.
    filing(page, by_ticker["VMAR"])
    expect(evidence).to_contain_text("0000789019")
    group.select_option("A")
    expect(evidence).to_contain_text(by_ticker["VMAR"]["cik"])
    command(page, "@pins MSFT")
    expect(page.locator("#shell-company")).to_contain_text("MSFT")
    command(page, "@recent VMAR")
    filing(page, by_ticker["VMAR"])
    command(page, "MSFT@NASDAQ FA <GO>")
    filing(page, by_ticker["MSFT"])
    expect(evidence).to_contain_text("0000789019")
    page.locator("#shell-inspect").click()
    command(page, "EQS")


def persisted_pins(page, rows):
    page.reload()
    expect(page.locator("#shell-inspect")).to_be_visible(timeout=90000)
    command(page, "@pins MSFT")
    command(page, "@pins 10-Q")
    filing(page, next(r for r in rows if r["ticker"] == "MSFT"))
    page.locator("#shell-navigation summary").press("Enter")
    remove = page.locator('#shell-pins button[aria-label^="Remove "]')
    for remaining in (1, 0):
        remove.first.press("Enter")
        expect(remove).to_have_count(remaining)
        expect(page.locator("#shell-pin-function")).to_be_focused()
    query = search(page, "@pins")
    expect(page.locator("#terminal-command-results")).to_contain_text("No matching saved")
    query.press("Escape")


def inject_faults(page, url, root, manifest, rows):
    """Change isolated browser responses only. Never overwrite the archive."""
    msft = next(r for r in rows if r["ticker"] == "MSFT")
    changes = {
        "MSFT": {"reported_shares": dict(msft["reported_shares"], filing_url=None)},
        "AAPL": {"reported_shares": msft["reported_shares"]},
        "GOOG": {"quarterly_filing": msft["quarterly_filing"]},
    }
    for ticker, key, field in (("VMAR", "reported_shares", "shares_filed"),
                               ("ADBE", "quarterly_filing", "filed")):
        row = next(r for r in rows if r["ticker"] == ticker)
        changes[ticker] = {key: {**row[key], field: manifest["as_of"]}}
    for path in (root / "index-data").glob("chunk-*.json"):
        chunk = json.loads(path.read_text())
        changed = False
        for r in chunk["rows"]:
            if r["ticker"] in changes:
                r.update(changes.pop(r["ticker"]))
                changed = True
        if changed:
            page.route(url + "index-data/" + path.name,
                       lambda route, _request=None, data=chunk: route.fulfill(json=data))
    assert not changes, changes.keys()


def check_faults(page):
    data = {r["ticker"]: r for r in download(page, "#monitor-export", MONITOR)}
    msft = data["MSFT"]
    assert msft["reported_shares"] == "7426194552" and not msft["share_filing"]
    command(page, "MSFT FA")
    host = page.locator("#terminal-filing")
    expect(host).to_contain_text("7,426,194,552")
    expect(host.get_by_role("link", name=re.compile("Open share-count filing index"))).to_have_count(0)
    expect(host.get_by_role("link", name=re.compile("Open complete original 10-Q"))).to_have_attribute("href", INDEX + "l")
    assert not data["ADBE"]["10q_filed"] and data["ADBE"]["reported_shares"]
    for ticker in ("VMAR", "AAPL"):
        assert not any(data[ticker][k] for k in ("reported_shares", "filed", "observed", "share_filing")), ticker
        command(page, ticker + " FA")
        expect(host).to_contain_text("No share-count evidence")
        assert MSFT not in host.inner_html()
    assert data["AAPL"]["10q_filed"] and not data["GOOG"]["10q_filed"]
    command(page, "GOOG FA")
    assert MSFT not in host.inner_html()
    expect(host).to_contain_text("No eligible 10-Q")


def check(browser, url, manifest, rows, width, height, fault_archive=None):
    page = browser.new_page(viewport={"width": width, "height": height}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    page.route_web_socket("**/*", lambda socket: socket.close())
    page.set_default_timeout(15000)
    try:
        if fault_archive:
            inject_faults(page, url, fault_archive, manifest, rows)
        response = page.goto(url)
        assert response.status == 200
        expect(page.locator("#monitor-body button").first).to_be_visible(timeout=90000)
        expect(page.locator("#shell-cutoff")).to_contain_text(manifest["as_of"])
        report = next(s for s in response.text().splitlines() if s.startswith("const report="))
        metadata = json.loads(report.split("=", 1)[1].rstrip(";"))
        for key in ("as_of", "snapshot_id", "sec_issuers", "build_commit"):
            assert metadata[key] == manifest[key], key
        assert metadata["latest_fact_date"] == manifest["latest"]["financial_facts"]
        assert metadata["row_count"] == manifest["symbols"]
        assert page.request.get(url + "refresh.json", max_redirects=0).json() == manifest
        if fault_archive:
            check_faults(page)
            assert not errors, errors
            print(width, "synthetic missing URL, wrong issuer and same-day receipts passed", flush=True)
            return
        if width == 1440:
            monitor(page, manifest, rows)
        navigate(page, rows)
        scan(page, manifest, rows)
        if width == 1440:
            for strategy in ("quality", "growth", "event_driven"):
                scan(page, manifest, rows, strategy, 250)
            scan(page, manifest, rows, "growth", query="SAH")
            scan(page, manifest, rows, "event_driven", query="ADGM")  # True zero revenue.
            scan(page, manifest, rows, require_price=True)
        if width in (1440, 320):
            persisted_pins(page, rows)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print(width, "archive search, focus, history, pins, links, issuer changes and EQS passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--width", type=int, choices=[w for w, _ in SIZES])
    parser.add_argument("--faults", action="store_true", help="Only run synthetic receipt controls")
    args = parser.parse_args()
    if not re.fullmatch(r"http://127\.0\.0\.1:\d+/?", args.url):
        parser.error("Supply the loopback HTTP server root")
    url = args.url.rstrip("/") + "/"
    manifest, rows = archive(args.archive)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height in SIZES:
            if args.width in (None, width):
                check(browser, url, manifest, rows, width, height, args.archive if args.faults else None)
        browser.close()
