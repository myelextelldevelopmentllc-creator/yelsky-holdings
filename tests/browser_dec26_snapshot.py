"""Independent checks against a local December SEC publication.

Run with the loopback URL and --archive PATH to the corresponding unpacked site.
The historical EQS contract is from f7fd571c. No external V8 CSV is assumed.
Use --faults separately to replay altered receipts in memory.
"""
import argparse
from collections import Counter
import csv
from datetime import date, datetime, timedelta, timezone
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
CASH_TAGS = {"operating_cash": "NetCashProvidedByUsedInOperatingActivities",
             "capex": "PaymentsToAcquirePropertyPlantAndEquipment"}
CASH_WEIGHTS = {"quality": "fcf_consistency", "growth": "fcf_growth_1y"}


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


def annual_basis(root, manifest, row, *, synthetic_starts=False):
    """Reconstruct the proved prefix from the independent issuer file."""
    packet = json.loads((root / "index-financials" / (row["cik"] + ".json")).read_text())
    assert all(packet[key] == manifest[key] for key in ("as_of", "snapshot_id"))
    history = packet["history"]
    periods = []
    for i, year in enumerate(history[:5]):
        end = date.fromisoformat(year["period_end"])
        if periods and end + timedelta(days=1) != date.fromisoformat(periods[-1]["start"]):
            break
        # Only the in-memory fault controls invent starts. A real packet
        # without dated operands never inherits a start from a nearby year.
        starts = year.get("period_starts", {})
        if synthetic_starts:
            starts = dict.fromkeys(CASH_TAGS, (date.fromisoformat(history[i + 1]["period_end"])
                                               + timedelta(days=1)).isoformat())
        lines = year["evidence"]
        values = year["values"]
        amounts = [values.get(k) for k in (*CASH_TAGS, "free_cash_flow")]
        if not all(type(v) in (float, int) and abs(v) < 2**53 for v in amounts):
            break
        operating, payment, reported = amounts
        if payment < 0 or operating - payment != reported:
            break
        if not all(k in lines and lines[k]["tag"] == tag and starts.get(k)
                   and lines[k].get("start", starts[k]) == starts[k]
                   and lines[k].get("end", year["period_end"]) == year["period_end"]
                   and lines[k].get("unit", "USD") == lines[k].get("currency", "USD") == "USD"
                   and lines[k].get("taxonomy", "us-gaap") == "us-gaap"
                   and lines[k].get("form", "10-K") in ("10-K", "10-K/A")
                   and str(lines[k].get("cik", row["cik"])).zfill(10) == row["cik"]
                   for k, tag in CASH_TAGS.items()):
            break
        sources = {(starts[k], lines[k]["filed"], lines[k]["accession"]) for k in CASH_TAGS}
        if len(sources) != 1:
            break
        start, filed, accession = sources.pop()
        if not (350 <= (end - date.fromisoformat(start)).days + 1 <= 380
                and end.isoformat() <= filed < manifest["as_of"]):
            break
        sec_index(row["cik"], accession)
        periods.append(dict(start=start, end=end.isoformat(), filed=filed, accession=accession,
                            cash=operating, payment=payment))
    return dict(cik=row["cik"], count=min(5, len(history)), periods=periods)


def cash_factors(row):
    # The row basis has already been checked against the issuer history.
    basis = row.get("cash_basis", {})
    flows = [p["cash"] - p["payment"] for p in basis.get("periods", [])]
    complete = 3 <= len(flows) == basis.get("count")
    return dict(fcf_consistency=sum(v > 0 for v in flows) / len(flows) if complete else None,
                fcf_growth_1y=flows[0] / flows[1] - 1 if len(flows) >= 2 and flows[1] > 0 else None)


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
        if "cash_basis" in r:
            assert r["cash_basis"] == annual_basis(root, manifest, r), r["ticker"]
            periods = r["cash_basis"]["periods"]
            if periods:
                current = periods[0]
                assert current["end"] == r["period_end"]
                assert (current["cash"], current["payment"]) == (r["metrics"]["operating_cash"], r["metrics"]["capex"])
                assert all(r["period_starts"][k] == current["start"] and r["evidence"][k]["tag"] == tag
                           and all(r["evidence"][k][f] == current[f] for f in ("accession", "filed"))
                           for k, tag in CASH_TAGS.items())
            if len(periods) >= 2:
                assert periods[1]["end"] == r["prior_end"]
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


# Checks on these specific 10-Ks are independent of the terminal's receipt code.
# The raw archive keeps its original ranks. The scan may only offer comparable inputs.
CHE = "0000019584"
MMM = "0000066740"
UNSUPPORTED = {
    CHE: {"revenue_growth", "revenue_growth_1y", "revenue_cagr_3y", "revenue_cagr_5y",
          "revenue_growth_consistency", "operating_margin_change", "operating_margin_stability"},
    MMM: {"revenue_cagr_5y", "revenue_growth_consistency", "operating_margin_stability"},
}


def verify_fiscal_inputs(root):
    def history(cik):
        items = json.loads((root / "index-financials" / (cik+".json")).read_text())["history"]
        assert [y["period_end"] for y in items] == [f"{year}-12-31" for year in range(2025, 2019, -1)]
        return items

    # 3M FY2024 Note 2 removes 8,068m of sales from its 2022 comparison.
    # The Dec25 payload uses that continuing column beside an original FY2021.
    mmm = history(MMM)
    assert [y["values"]["revenue"]/1e6 for y in mmm] == [24948, 24575, 24610, 26161, 35355, 32184]
    assert mmm[3]["evidence"]["revenue"]["accession"] == "0000066740-25-000006"
    assert mmm[4]["evidence"]["revenue"]["accession"] == "0000066740-23-000014"
    # Chemed consolidated totals and VITAS, in USD thousands. Only the
    # newest selected receipt is a consolidated figure on this archive.
    che = history(CHE)
    totals = [2529978, 2431287, 2264417, 2134963, 2139261, 2079583]
    selected = [y["values"]["revenue"]/1000 for y in che]
    assert selected == [totals[0], 1530978, 1315065, 1201564, 1261246, 1334667]
    assert all(got != total for got, total in zip(selected[1:], totals[1:], strict=True))
    assert che[0]["evidence"]["revenue"]["accession"] == "0001562762-26-000020"


def screen_view(row, strategy):
    result = row["screens"][strategy]
    held = UNSUPPORTED.get(row["cik"], set())
    components = set(result.get("components", {}))
    signals = {k for k, v in result.get("signals", {}).items() if v is not None}
    if held.intersection(components | signals):
        reason = "unsupported_issuer_revenue" if row["cik"] == CHE else "changed_statement_scope"
        return dict(result, score=None, rank=None, reason=reason)
    return result


def scan(page, manifest, rows, strategy="quality", limit=50, query="", require_price=False, weights=None):
    page.locator("#scan-strategy").select_option(strategy)
    page.locator("#scan-limit").fill(str(limit))
    page.locator("#scan-query").fill(query)
    page.locator("#scan-price").set_checked(require_price)
    if weights:
        page.locator("#scan-custom").check()
        for key, value in weights.items():
            page.locator(f'#scan-weights input[data-factor="{key}"]').fill(str(value))
    expect(page.locator("#export-scan")).to_be_disabled()
    started = page.evaluate("Date.now()")
    page.get_by_role("button", name="Run scan", exact=True).click()
    ended = page.evaluate("Date.now()")
    def score(r):
        screen = r["screens"][strategy]
        if not weights:
            return screen["score"]
        # With one unit of weight on one factor, its saved percentile is
        # the exact custom score, provided the original value is proved.
        key = CASH_WEIGHTS[strategy]
        value = cash_factors(r)[key]
        component = screen.get("components", {}).get(key)
        if value is not None and component and component["value"] == value:
            return component["percentile"]
        return None

    saved_rows = [r for r in rows if r["screens"][strategy]["score"] is not None]
    assert len(saved_rows) == manifest["screened_counts"][strategy]
    # Assert the publisher's counts before applying any display exclusions.
    saved_rows = [r for r in saved_rows if screen_view(r, strategy)["score"] is not None]
    eligible = [r for r in saved_rows if score(r) is not None]
    matches = [r for r in eligible if query in (r["ticker"] + " " + r["name"]).upper() and not require_price]
    ranked = sorted(matches, key=lambda r: (-score(r), r["ticker"], r["exchange"]))[:limit]
    expect(page.locator("#scan-metadata")).to_contain_text(f"{len(rows):,} candidates evaluated · {len(matches):,} matches")
    views = (screen_view(r, strategy) for r in rows)
    rejected = Counter(view["reason"] for view in views if view["score"] is None)
    if len(eligible) < len(saved_rows):
        rejected["minimum_score_or_factor_coverage"] += len(saved_rows) - len(eligible)
    if (query or require_price) and len(eligible) > len(matches):
        rejected["company_filter" if query else "dated_price_required"] = len(eligible) - len(matches)
    for reason in ("changed_statement_scope", "unsupported_issuer_revenue"):
        if rejected[reason]:
            expect(page.locator("#scan-exclusions")).to_contain_text(reason.replace("_", " "))
    counts = page.locator("#scan-exclusions strong").all_text_contents()
    assert sorted(int(n.replace(",", "")) for n in counts) == sorted(rejected.values())
    keys = page.locator("#rows .row-star").evaluate_all("buttons => buttons.map(b => b.dataset.security)")
    assert keys == [f"{r['cik']}:{r['exchange']}:{r['ticker']}" for r in ranked[:25]]
    records = download(page, "#export-scan", EQS)
    config = dict(indicators={}, strategy=strategy, minScore=0, limit=limit, query=query, sic="",
                  minRevenue=None, minFcf=None, minMargin=None, maxLeverage=None, minPrice=None, maxPrice=None,
                  excludeEstimatedCaps=False, positiveFcf=False, positiveTrailingFcf=False,
                  requirePrice=require_price, watchlist=False, weights=weights)
    for rank, (item, r) in enumerate(zip(records, ranked, strict=True), 1):
        stamp = item["Scan time UTC"]
        assert stamp.endswith("Z") and stamp == records[0]["Scan time UTC"]
        assert started <= round(datetime.fromisoformat(stamp).timestamp() * 1000) <= ended
        for key in ("Score", "Rank", "Revenue USD", "FCF USD", *EQS[-6:]):
            item[key] = number(item[key])
        for key in ("Scan criteria JSON", "Selection indicators JSON"):
            item[key] = json.loads(item[key])
        indicators = dict(r["selection"]["values"])
        if indicators["fcf_consistency"] != cash_factors(r)["fcf_consistency"]:
            indicators["fcf_consistency"] = None
        if (r["metrics"].get("capex") or 0) < 0:
            indicators.update(fcf=None, fcf_consistency=None)
        for key in UNSUPPORTED.get(r["cik"], set()).intersection(indicators):
            indicators[key] = None
        saved = [screen_view(r, s).get(k) for s in ("quality", "growth", "value") for k in ("score", "rank")]
        expected = (r["ticker"], r["name"], r["exchange"], score(r), rank, strategy,
                    manifest["as_of"], manifest["snapshot_id"], stamp, r["metrics"].get("revenue"), cash(r),
                    "", "", config, "pending", indicators, "", "", r["cik"], "", "", "no_quote_feed",
                    "custom_weights" if weights else "saved_rankings", *saved)
        for key, value in zip(EQS, expected, strict=True):
            assert item[key] == value, (r["ticker"], key, item[key], value)
    criteria = CASH_WEIGHTS[strategy] if weights else query or ("dated price required" if require_price else "all")
    print(strategy, criteria, len(records), "of", len(matches), "matches verified across 29 columns", flush=True)


def cash_scans(page, manifest, rows, metadata):
    page.locator("#scan-form").get_by_text("Customize factor weights", exact=True).click()
    for strategy, factor in CASH_WEIGHTS.items():
        keys = metadata["screen_configs"][strategy]["weights"]
        assert factor in keys
        scan(page, manifest, rows, strategy, weights={key: int(key == factor) for key in keys})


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


def cash_controls(root, manifest, rows, changes):
    """Synthetic starts on Dec 25 operands, kept out of the archive check."""
    if any("cash_basis" in r for r in rows) or manifest["as_of"] != "2026-12-25":
        return None
    source = {r["ticker"]: r for r in rows}
    expected = {}
    for ticker in ("ACAD", "PPC", "ABM", "ACU", "ADMA", "ACMR", "ACNT", "AGX"):
        row = source[ticker]
        basis = annual_basis(root, manifest, row, synthetic_starts=True)
        periods = basis["periods"]
        assert basis["count"] == 5 and len(periods) == (2 if ticker == "PPC" else 5)
        patch = dict(cash_basis=basis, period_starts=dict.fromkeys(CASH_TAGS, periods[0]["start"]))
        changes[ticker] = patch
        if ticker == "ACU":
            basis["cik"] = source["ACAD"]["cik"]
        elif ticker == "ADMA":
            periods[1]["filed"] = manifest["as_of"]
        elif ticker == "ACMR":
            periods[1]["payment"] = -1
        elif ticker == "ACNT":
            periods[1]["cash"] = periods[1]["payment"]  # Zero denominator.
        elif ticker == "AGX":
            patch["prior_end"] = periods[2]["end"]
        else:
            if ticker == "ABM":
                periods.pop()  # Four proved positives cannot erase the unproved fifth year.
            expected[ticker] = {**row, **patch}
    # Three of PPC's five cash/payment pairs come from different filings.
    # Its first two valid years suffice for growth but never consistency.
    assert cash_factors(expected["PPC"]) == dict(fcf_consistency=None, fcf_growth_1y=653150000/1531627000 - 1)
    assert cash_factors(expected["ACAD"]) == dict(fcf_consistency=3/5, fcf_growth_1y=105146000/157196000 - 1)
    assert not annual_basis(root, manifest, source["SAH"], synthetic_starts=True)["periods"]
    return [expected.get(r["ticker"], r) for r in rows]


def inject_faults(page, url, root, manifest, rows):
    """Change isolated browser responses only. Never overwrite the archive."""
    msft = next(r for r in rows if r["ticker"] == "MSFT")
    changes = {
        "MSFT": {"reported_shares": dict(msft["reported_shares"], filing_url=None)},
        "AAPL": {"reported_shares": msft["reported_shares"]},
        "GOOG": {"quarterly_filing": msft["quarterly_filing"]},
    }
    expected = cash_controls(root, manifest, rows, changes)
    for ticker, key, field in (("VMAR", "reported_shares", "shares_filed"),
                               ("ADBE", "quarterly_filing", "filed"),
                               ("A", "quarterly_filing", "filed")):
        row = next(r for r in rows if r["ticker"] == ticker)
        if key == "quarterly_filing":
            # Only the quarter's header moves. Its underlying facts still
            # carry the original date. Adobe's shares use that accession,
            # while Agilent's shares come from a separate filing.
            quarter = row[key]
            assert any(f["accession"] == quarter["accession"] and f["filed"] == quarter["filed"]
                       for f in quarter["facts"])
            assert (quarter["accession"] == row["reported_shares"]["accession"]) == (ticker == "ADBE")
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
    return expected


def check_faults(page, rows):
    data = {r["ticker"]: r for r in download(page, "#monitor-export", MONITOR)}
    msft = data["MSFT"]
    assert msft["reported_shares"] == "7426194552" and not msft["share_filing"]
    command(page, "MSFT FA")
    host = page.locator("#terminal-filing")
    expect(host).to_contain_text("7,426,194,552")
    expect(host.get_by_role("link", name=re.compile("Open share-count filing index"))).to_have_count(0)
    expect(host.get_by_role("link", name=re.compile("Open complete original 10-Q"))).to_have_attribute("href", INDEX + "l")
    assert not data["ADBE"]["10q_filed"] and not data["A"]["10q_filed"]
    agilent = next(r for r in rows if r["ticker"] == "A")
    proof = agilent["reported_shares"]
    link = sec_index(agilent["cik"], proof["accession"])
    assert data["A"]["reported_shares"] == str(int(proof["shares"]))
    assert data["A"]["filed"] == proof["shares_filed"] and data["A"]["observed"] == proof["shares_date"]
    assert data["A"]["share_filing"] == link
    command(page, "A FA")
    expect(host).to_contain_text("No eligible 10-Q")
    expect(host.get_by_role("link", name=re.compile("Open share-count filing index"))).to_have_attribute("href", link)
    for ticker in ("VMAR", "AAPL", "ADBE"):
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
            controls = inject_faults(page, url, fault_archive, manifest, rows)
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
            check_faults(page, rows)
            if controls is not None:
                print(width, "synthetic dated cash controls on archived operands", flush=True)
                command(page, "EQS")
                cash_scans(page, manifest, controls, metadata)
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
            for strategy in ("quality", "event_driven", "growth", "quantitative", "turnaround"):
                for query in ("CHE CHEMED", "MMM 3M"):
                    scan(page, manifest, rows, strategy, query=query)
            scan(page, manifest, rows, "quality", query="PPC")
            scan(page, manifest, rows, "growth", query="SAH")
            scan(page, manifest, rows, "event_driven", query="ADGM")  # True zero revenue.
            scan(page, manifest, rows, require_price=True)
            cash_scans(page, manifest, rows, metadata)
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
    verify_fiscal_inputs(args.archive)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height in SIZES:
            if args.width in (None, width):
                check(browser, url, manifest, rows, width, height, args.archive if args.faults else None)
        browser.close()
