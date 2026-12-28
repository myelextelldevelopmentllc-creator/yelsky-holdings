"""Measure annual cash compatibility without rewriting, fetching or serving a site."""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import re

from research.report import _sec_cash_view
from scripts.audits.issuer_evidence import (
    DECODER, _annual_cash, annual, check_export, day, evidence, issuer_signature, number, require,
)


FCF = "free_cash_flow"
OPERANDS = ("operating_cash", "capex")


def compare_period(period, cik, as_of):
    """Separate invalid archived arithmetic from absent proof of duration."""
    values = period["values"]
    stored = values.get(FCF)
    checked = period
    if stored is not None:
        require(number(stored) and all(number(values.get(k)) for k in OPERANDS)
                and stored == values["operating_cash"] - values["capex"],
                "Invalid archived cash calculation")
        # The strict publication audit stops at the first incompatible pair.
        # In this diagnostic only, continue validating all other facts against
        # the same source after isolating that specific derivation.
        try:
            _annual_cash(period)
        except ValueError:
            checked = {**period, "values": {**values, FCF: None}}
            _annual_cash(checked)
    row = {**checked, "cik": cik, "metrics": checked["values"]}
    annual(row, [checked], day(as_of))
    if stored is None:
        return "withheld" if FCF in values else "absent"
    current = {**period, "cik": cik, "prior": {}, "history": [period]}
    replayed, _, _ = _sec_cash_view(current, {}, as_of)
    if replayed["values"].get(FCF) is not None:
        require(checked is period and replayed["values"][FCF] == stored, "Unsafe cash replay")
        return "supported"
    if values["capex"] < 0:
        return "negative_payment"
    left, right = (period["evidence"][field] for field in OPERANDS)
    if any(left[key] != right[key] for key in ("filed", "accession")):
        return "different_receipts"
    if any(not period["evidence"][k].get("start", period.get("period_starts", {}).get(k))
           for k in OPERANDS):
        return "missing_duration"
    return "other_publication_guard"


def replay(root):
    """Check each listing and return local exclusion details, never raw amounts."""
    root = Path(root).resolve()

    def read(path):
        source = root / path
        require(source.resolve().is_relative_to(root), "Unexpected path")
        return source.read_text(encoding="utf-8")

    manifest = DECODER.decode(read("refresh.json"))
    report, _ = DECODER.raw_decode(read("index.html").split("const report=", 1)[1])
    as_of = report["as_of"]
    cutoff = day(as_of)
    build = report["data_build_id"]
    require(manifest["release_policy"] == "sec_issuers_v1"
            and all(report[k] == manifest[k] for k in ("as_of", "snapshot_id", "build_commit", "sec_issuers"))
            and re.fullmatch("[0-9a-f]{64}", report["snapshot_id"])
            and re.fullmatch("[0-9a-f]{32}", build)
            and not report["rows"], "Invalid SEC snapshot")
    edition = "financial_build_id" in report
    if edition:
        require(report["financial_build_id"] == build, "Financial build mismatch")
    if edition or "financial_history_root" in report:
        require(report.get("financial_history_root") == "index-financials",
                "Unexpected financial history root")
    symbols, issuers, outcomes = set(), {}, Counter()
    affected, exports = set(), []
    impacted = Counter()
    csv_path = root / "index.csv"
    require(csv_path.resolve().is_relative_to(root), "Unexpected CSV path")
    with csv_path.open(encoding="utf-8-sig", newline="") as stream:
        lines = csv.DictReader(stream)
        require(lines.fieldnames and len(lines.fieldnames) == len(set(lines.fieldnames)), "Invalid CSV header")
        for i, part in enumerate(report["row_chunks"]):
            path = f"index-data/chunk-{i:04d}.json"
            require(part["path"] == path, "Unexpected chunk")
            packet = DECODER.decode(read(path))
            require(packet["build_id"] == build and len(packet["rows"]) == part["count"] > 0,
                    "Invalid chunk identity or count")
            for row in packet["rows"]:
                cik, ticker = row["cik"], row["ticker"]
                require(re.fullmatch("[0-9]{10}", cik) and int(cik) and ticker and ticker not in symbols,
                        "Invalid issuer or duplicate ticker")
                symbols.add(ticker)
                line = next(lines, None)
                require(line and None not in line and None not in line.values(), "Invalid CSV row")
                check_export(row, line, report)
                evidence(row, cutoff)
                name = f"index-financials/{cik}.json"
                require(row["history_path"] == name, "Incorrect annual file")
                signature = issuer_signature(row)
                require(isinstance(row["metrics"], dict) and isinstance(row["evidence"], dict),
                        "Invalid annual row")
                if cik in issuers:
                    previous, decisions = issuers[cik]
                    require(previous == signature and all(number(v) or v is None for v in row["metrics"].values()),
                            "Conflicting issuer rows")
                else:
                    data = DECODER.decode(read(name))
                    require(data["snapshot_id"] == report["snapshot_id"] and data["as_of"] == as_of
                            and data.get("cik", cik) == cik, "Issuer snapshot mismatch")
                    if edition:
                        require(data.get("cik") == cik and data.get("build_id") == build, "Wrong annual build")
                    else:
                        require("build_id" not in data, "Undeclared annual build")
                    history = data["history"]
                    latest = history[0] if history else {"values": {}, "evidence": {}}
                    require(all(row.get(k) == latest.get(k) for k in ("annual_sources", "annual_exclusions")),
                            "Annual source selection mismatch")
                    require((latest.get("period_end"), latest["values"], latest["evidence"],
                             latest.get("period_starts")) == (row["period_end"], row["metrics"], row["evidence"],
                                                              row.get("period_starts")),
                            "Issuer row disagrees with annual file")
                    decisions = []
                    last = cutoff
                    for period in history:
                        require(("period_starts" in period) == ("period_starts" in row),
                                "Annual date schema mismatch")
                        end = day(period["period_end"])
                        require(end < last, "Duplicate or unordered fiscal period")
                        last = end
                        reason = compare_period(period, cik, as_of)
                        outcomes[reason] += 1
                        unsafe = reason not in ("supported", "absent", "withheld")
                        decisions.append(reason if unsafe else None)
                        if unsafe:
                            affected.add(cik)
                    issuers[cik] = signature, decisions
                if decisions and decisions[0]:
                    exports.append({"cik": cik, "ticker": ticker, "reason": decisions[0]})
                    if row.get("model", {}).get("model_type") == "operating_dcf":
                        impacted["operating_model_rows_to_review"] += 1
                if any(decisions[:5]) and any("fcf_consistency" in (v.get("components") or {})
                                              for v in row["screens"].values()):
                    impacted["screen_rows_to_review"] += 1
        require(next(lines, None) is None, "Extra CSV rows")
    require(len(symbols) == report["row_count"] == manifest["symbols"] > 0
            and len(issuers) == report["sec_issuers"] > 0, "Coverage mismatch")
    return {"as_of": as_of, "snapshot": report["snapshot_id"], "archived_commit": report["build_commit"],
            "issuers": len(issuers), "listings": len(symbols), "periods": sum(outcomes.values()),
            "rebuild_required_periods": sum(n for k, n in outcomes.items() if k not in ("supported", "absent", "withheld")),
            "affected_issuers": len(affected), "outcomes": dict(outcomes),
            "current_exports": exports, "review": dict(impacted)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    args = parser.parse_args()
    result = replay(args.site)
    result["current_export_count"] = len(result.pop("current_exports"))
    print(json.dumps(result, indent=2, sort_keys=True))
    raise SystemExit(1 if result["rebuild_required_periods"] else 0)
