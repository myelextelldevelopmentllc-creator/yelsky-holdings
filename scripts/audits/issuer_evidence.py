"""Check an exported SEC Graphite site offline. Compare like periods across two builds.

Run python -m scripts.audits.issuer_evidence data/site [--previous older/site].
Dates use the report's previous-day availability rule. Changes describe published
evidence, not necessarily issuer restatements. No quotes or security types inferred.
"""
import argparse
import csv
from datetime import date, datetime
import json
import math
from pathlib import Path
import re

from research.metrics import ANNUAL, TAGS
from scripts.site_health import reject_constant, unique_object

DECODER = json.JSONDecoder(object_pairs_hook=unique_object, parse_constant=reject_constant)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def day(value):
    parsed = date.fromisoformat(value)
    require(value == parsed.isoformat(), "Expected a calendar date in YYYY-MM-DD format")
    return parsed


def dates(end, filed, cutoff):
    require(day(end) <= day(filed) < cutoff, "Ineligible observation or filing date")


def number(value):
    return type(value) in (float, int) and math.isfinite(value)


def index_url(cik, accession):
    require(re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession), "Invalid accession")
    return (f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/"
            f"{accession.replace('-', '')}/{accession}-index.htm")


def evidence(row, cutoff):
    cik = row["cik"]
    share = row["reported_shares"]
    if share is not None:
        dates(share["shares_date"], share["shares_filed"], cutoff)
        count = share["shares"]
        require(number(count) and 0 < count <= 1e13 and int(count) == count, "Invalid shares")
        require(share["filing_url"] == index_url(cik, share["accession"]), "Wrong share index")
    q = row["quarterly_filing"]
    if q["status"] == "available":
        require(q.get("form") in ("10-Q", "10-Q/A"), "Invalid quarterly form")
        dates(q["period_end"], q["filed"], cutoff)
        url = index_url(cik, q["accession"])
        require(q["source_url"] in (url, url + "l"), "Wrong quarterly index")
        for fact in q["facts"]:
            require(fact["accession"] == q["accession"] and fact["filed"] == q["filed"],
                    "Quarterly filing mismatch")
            dates(fact["end"], fact["filed"], cutoff)
            require(number(fact["value"]), "Invalid quarterly value")
    else:
        require(q["status"] == "unavailable" and not q.get("facts"), "Invalid quarterly status")
    for event in row["event_evidence"]:
        require(day(event["filing_date"]) < cutoff, "Event outside cutoff")
    trailing = row["trailing"]
    if trailing["status"] == "available":
        for kind, field in (("current", "period_end"), ("prior", "comparable_end")):
            pair = trailing["evidence"][kind]
            require(len(pair) == 2, "Incomplete cash flow evidence")
            for proof in pair:
                dates(trailing[field], proof["filed"], cutoff)


def _issuer_matches(issuer, cik):
    return (type(issuer) in (str, int) and re.fullmatch(r"[0-9]{1,10}", str(issuer))
            and int(issuer) == int(cik) > 0)


def _annual_receipt(proof, cik, end):
    # A filing agent may have submitted the statement on the issuer's behalf.
    accession = proof.get("accession")
    return (isinstance(accession, str)
            and re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession)
            and int(accession[:10]) > 0 and int(accession[-6:]) > 0
            and _issuer_matches(proof.get("cik", cik), cik) and proof.get("end", end) == end
            and proof.get("taxonomy", "us-gaap") == "us-gaap"
            and proof.get("unit", "USD") == "USD" and proof.get("currency", "USD") == "USD"
            and proof.get("form", "10-K") in ("10-K", "10-K/A"))


def _annual_cash(period):
    """Check the published amount independently of the report builder.

    A signed negative outlay, different filing receipts or unproved comparable
    fiscal spans require an explicit null. A legacy packet without any start
    metadata must still balance and pass both the sign and receipt checks.
    Missing or malformed source observations cannot justify a numeric result.
    """
    values, proofs = period["values"], period["evidence"]
    field = "free_cash_flow"
    if "operating_cash" not in values or "capex" not in values:
        # A negative payment alone is also explicitly marked as withheld.
        require(field not in values or (values[field] is None and values.get("capex", 0) < 0),
                "Free cash flow without both inputs")
        return
    require(field in values, "Missing free cash flow")
    cash, payment = proofs["operating_cash"], proofs["capex"]
    if cash["accession"] == payment["accession"] and "form" in cash and "form" in payment:
        require(cash["form"] == payment["form"], "Conflicting annual filing forms")
    grounds = []
    if values["capex"] < 0:
        grounds.append("negative capital payment")
    if cash["filed"] != payment["filed"] or cash["accession"] != payment["accession"]:
        grounds.append("different filing receipts")
    starts = period.get("period_starts", {})
    if "period_starts" in period or "start" in cash or "start" in payment:
        dates_seen = set()
        for key in ("operating_cash", "capex"):
            proof = proofs[key]
            start = proof.get("start", starts.get(key))
            if "start" not in proof and key not in starts:
                grounds.append(f"unproved {key} start")
                continue
            require(isinstance(start, str) and starts.get(key, start) == start,
                    "Invalid annual cash start")
            first, end = day(start), day(period["period_end"])
            require(first <= end, "Invalid annual cash interval")
            dates_seen.add(first)
            if not 350 <= (end - first).days + 1 <= 380:
                grounds.append(f"nonannual {key} duration")
        if len(dates_seen) > 1:
            grounds.append("different fiscal starts")
    if grounds:
        require(values[field] is None,
                f"Free cash flow for {period['period_end']} must be withheld due to {', '.join(grounds)}")
    else:
        require(number(values[field]) and values[field] == values["operating_cash"] - values["capex"],
                "Free cash flow mismatch")


def _annual_metadata(period, cik):
    """Accept only dated public SEC metadata, never a private local source object."""
    excluded = period.get("annual_exclusions", {})
    require(isinstance(excluded, dict) and set(excluded) <= TAGS.keys()
            and not set(excluded).intersection(period["values"])
            and all(v in ("conflicting_annual_observations", "unproved_annual_observation")
                    for v in excluded.values()), "Invalid annual exclusion")
    members = period.get("annual_sources", [])
    require(isinstance(members, list), "Invalid annual sources")
    name = "CIK" + str(cik).zfill(10) + ".json"
    urls = {
        "member_extracted": "https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip#" + name,
        "response_retrieved": "https://data.sec.gov/api/xbrl/companyfacts/" + name,
    }
    used = set()
    for source in members:
        require(isinstance(source, dict)
                and set(source) == {"event", "recorded_at_utc", "url", "member_sha256", "fields"}
                and isinstance(source["event"], str) and source["event"] in urls
                and source["url"] == urls[source["event"]]
                and isinstance(source["member_sha256"], str)
                and re.fullmatch(r"[0-9a-f]{64}", source["member_sha256"]), "Invalid annual origin")
        stamp = source["recorded_at_utc"]
        require(isinstance(stamp, str) and stamp.endswith("+00:00")
                and datetime.fromisoformat(stamp).isoformat() == stamp, "Invalid annual event time")
        fields = source["fields"]
        require(isinstance(fields, list) and fields and all(isinstance(k, str) for k in fields)
                and sorted(set(fields)) == fields and used.isdisjoint(fields)
                and all("value" in period["evidence"].get(k, {})
                        and period["evidence"][k]["filed"] <= stamp[:10] for k in fields),
                "Ambiguous annual attribution")
        used.update(fields)


def annual(row, history, cutoff):
    require((history[0]["period_end"] if history else None) == row["period_end"],
            "Annual period mismatch")
    current = history[0] if history else {"values": {}, "evidence": {}}
    require(current["evidence"] == row["evidence"], "Annual evidence mismatch")
    for field in ("annual_exclusions", "annual_sources"):
        require(current.get(field) == row.get(field), "Annual source selection mismatch")
    require(current.get("period_starts") == row.get("period_starts"), "Annual start mismatch")
    metrics = {k: v for k, v in row["metrics"].items() if k != "revenue_growth"}
    require(all(number(v) or (k == "free_cash_flow" and v is None) for k, v in metrics.items())
            and current["values"] == metrics, "Annual value mismatch")
    last = cutoff
    records = {}
    for period in history:
        end = period["period_end"]
        require(("period_starts" in period) == ("period_starts" in row)
                and isinstance(period.get("period_starts", {}), dict), "Invalid annual start map")
        require(_issuer_matches(period.get("cik", row["cik"]), row["cik"]), "Annual issuer mismatch")
        require(day(end) < last, "Duplicate or unordered fiscal year")
        last = day(end)
        values, proofs = period["values"], period["evidence"]
        require(set(values) - {"free_cash_flow"} == set(proofs), "Missing annual evidence")
        for key, proof in proofs.items():
            dates(end, proof["filed"], cutoff)
            require(number(values[key]) and proof["tag"] in TAGS.get(key, ())
                    and _annual_receipt(proof, row["cik"], end),
                    "Invalid annual fact")
            if "value" in proof:
                require(number(proof["value"]) and proof["value"] == values[key],
                        "Annual source amount mismatch")
                require(all(k in proof for k in ("cik", "end", "taxonomy", "unit", "currency", "form")),
                        "Incomplete annual source")
                if key in ANNUAL:
                    start = proof.get("start")
                    if start is not None:
                        require(330 <= (day(end)-day(start)).days <= 380
                                and period.get("period_starts", {}).get(key, start) == start,
                                "Annual source interval mismatch")
                    else:
                        require(key not in period.get("period_starts", {}),
                                "Missing annual source interval")
                else:
                    require("start" not in proof and key not in period.get("period_starts", {}),
                            "Instant fact has a duration")
            records[row["cik"], end, key] = (values[key], proof["filed"], proof["accession"], proof["tag"])
        _annual_metadata(period, row["cik"])
        _annual_cash(period)
    return records


def check_export(row, line, report):
    shares = row["reported_shares"] or {}
    name = row["name"]
    if name.lstrip().startswith(("=", "+", "-", "@")):
        name = "'" + name
    fields = {"issuer_name": name, "sic": row["sic"], "ticker": row["ticker"], "exchange": row["exchange"], "cik": row["cik"],
              "fiscal_period_end": row["period_end"], "revenue_usd": row["metrics"].get("revenue"),
              "free_cash_flow_usd": row["metrics"].get("free_cash_flow"),
              "reported_shares": shares.get("shares"), "shares_observed_date": shares.get("shares_date"),
              "shares_filed_date": shares.get("shares_filed"), "share_filing_url": shares.get("filing_url")}
    unavailable = report["unavailable_strategies"]
    for key in dict.fromkeys(("quality", "growth", "value", *report["screen_configs"], *unavailable)):
        screen = row["screens"].get(key, {})
        fields[key + "_score"] = screen.get("score")
        fields[key + "_reason"] = screen.get("reason", unavailable.get(key, "not_run"))
    market = ("daily_close_usd", "daily_close_date", "market_cap_usd", "market_cap_date",
              "daily_close_source", "market_cap_source", "market_cap_estimated")
    require(set(line) == set(fields).union(market), "Unexpected CSV columns")
    for field in market:
        require(line[field] == "", "Unexpected market data in SEC CSV")
    for field, value in fields.items():
        require(line[field] == ("" if value is None else str(value)), f"CSV mismatch in {field}")


def issuer_signature(row):
    """All listing copies must agree before an issuer history can be reused."""
    return (row["reported_shares"], row["quarterly_filing"], row["period_end"],
            row["metrics"], row["evidence"], row.get("period_starts"),
            row.get("annual_sources"), row.get("annual_exclusions"))


def read_site(root):
    html = (root / "index.html").read_text(encoding="utf-8")
    marker = "const report="
    start = html.index(marker) + len(marker)
    report, _ = DECODER.raw_decode(html, start)
    cutoff = day(report["as_of"])
    snapshot = report["snapshot_id"]
    manifest = DECODER.decode((root / "refresh.json").read_text(encoding="utf-8"))
    for field in ("snapshot_id", "as_of", "sec_issuers", "build_commit"):
        require(manifest[field] == report[field], f"Manifest mismatch in {field}")
    require(isinstance(snapshot, str) and re.fullmatch(r"[0-9a-f]{64}", snapshot), "Invalid snapshot")
    require(isinstance(report.get("data_build_id"), str) and re.fullmatch(r"[0-9a-f]{32}", report["data_build_id"]),
            "Invalid build identity")
    edition = "financial_build_id" in report
    if edition:
        require(report["financial_build_id"] == report["data_build_id"], "Financial build mismatch")
    if edition or "financial_history_root" in report:
        require(report.get("financial_history_root") == "index-financials", "Financial history root mismatch")
    require(all(type(v) is int and v > 0 for v in
                (manifest["sec_issuers"], manifest["symbols"], report["row_count"])), "Invalid counts")
    require(manifest["release_policy"] == "sec_issuers_v1" and report["row_count"] > 0 and
            report["row_count"] == manifest["symbols"] and not report["rows"], "Expected SEC export")
    issuers, symbols, facts = {}, set(), {}
    with (root / "index.csv").open(encoding="utf-8", newline="") as f:
        export = csv.DictReader(f)
        require(export.fieldnames and len(export.fieldnames) == len(set(export.fieldnames)),
                "Missing or duplicate CSV headings")
        for i, part in enumerate(report["row_chunks"]):
            name = f"index-data/chunk-{i:04d}.json"
            require(part["path"] == name, "Unexpected report chunk")
            chunk = DECODER.decode((root / name).read_text(encoding="utf-8"))
            require(chunk["build_id"] == report["data_build_id"] and
                    len(chunk["rows"]) == part["count"] > 0, "Chunk identity or size mismatch")
            for row in chunk["rows"]:
                cik, symbol = row["cik"], row["ticker"]
                require(re.fullmatch(r"[0-9]{10}", cik) and int(cik), "Invalid CIK")
                require(symbol and symbol not in symbols, "Duplicate or empty symbol")
                symbols.add(symbol)
                line = next(export, None)
                require(line is not None and None not in line and None not in line.values(), "Invalid CSV row")
                try:
                    require(all(row[key] is None for key in ("market_price", "market_cap_usd", "market_cap_date",
                                "market_cap_provenance", "published_price_history", "fmp_research")),
                            "Unexpected market data in SEC report")
                    check_export(row, line, report)
                    evidence(row, cutoff)
                    filename = f"index-financials/{cik}.json"
                    require(row["history_path"] == filename, "Incorrect history path")
                    signature = issuer_signature(row)
                    if cik in issuers:
                        require(issuers[cik] == signature, "Conflicting issuer facts across tickers")
                        continue
                    issuers[cik] = signature
                    history = DECODER.decode((root / filename).read_text(encoding="utf-8"))
                    if edition:
                        require(history.get("cik") == cik, "History issuer mismatch")
                        require(history.get("build_id") == report["data_build_id"], "History build mismatch")
                    else:
                        require("build_id" not in history, "Undeclared history build")
                        require(_issuer_matches(history.get("cik", cik), cik), "History issuer mismatch")
                    require(history["snapshot_id"] == snapshot and day(history["as_of"]) == cutoff,
                            "History snapshot mismatch")
                    facts.update(annual(row, history["history"], cutoff))
                except (ValueError, KeyError, TypeError) as exc:
                    raise ValueError(f"{cik} / {symbol} — {exc}") from exc
        require(next(export, None) is None, "Extra CSV rows")
    require(len(symbols) == manifest["symbols"] and len(issuers) == report["sec_issuers"],
            "Report coverage mismatch")
    counts = {"as_of": cutoff.isoformat(), "snapshot_id": snapshot, "build_commit": report["build_commit"],
              "issuers": len(issuers), "symbols": len(symbols), "annual_facts": len(facts),
              "issuers_with_annual_period": sum(v[2] is not None for v in issuers.values()),
              "issuers_with_quarterly_filing": sum(v[1]["status"] == "available" for v in issuers.values()),
              "issuers_with_reported_shares": sum(v[0] is not None for v in issuers.values())}
    return counts, facts


def audit(root, previous=None):
    counts, new = read_site(root)
    if previous is not None:
        prior, old = read_site(previous)
        require(prior["as_of"] < counts["as_of"], "Comparison needs an earlier cutoff")
        common = old.keys() & new.keys()
        changes = []
        for key in sorted(common):
            if old[key] != new[key]:
                changes.append({"cik": key[0], "period_end": key[1], "metric": key[2],
                                "kind": "value" if old[key][0] != new[key][0] else "source",
                                "before": dict(zip(("value", "filed", "accession", "tag"), old[key])),
                                "after": dict(zip(("value", "filed", "accession", "tag"), new[key]))})
        counts["comparison"] = {"previous": prior, "comparable_facts": len(common),
                                "only_in_prior": len(old) - len(common),
                                "only_in_current": len(new) - len(common), "changes": changes}
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--previous", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(audit(args.site, args.previous), indent=2, allow_nan=False))
    except (KeyError, ValueError, TypeError, OSError, csv.Error, OverflowError) as error:
        parser.error(str(error))
