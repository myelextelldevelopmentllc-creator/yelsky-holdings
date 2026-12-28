"""Audit a local WDI snapshot and optional public /series receipt without retrieving data.

Run python3 -m scripts.audit_macro_coverage world-indicators.json --as-of YYYY-MM-DD
[--series public-series.json] [--detail]. The supplied date anchors the ten complete
calendar years of the report. These are revised snapshots, not release histories.
"""
import argparse
from datetime import date, datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re

from scripts import source_refresh, world_indicators as wdi


def _load(path, limit):
    with path.open("rb") as stream:
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Input exceeds the published size limit")
    payload = json.loads(raw.decode("utf-8"), object_pairs_hook=wdi._unique_fields,
                         parse_float=wdi._csv_number)
    return payload, sha256(raw).hexdigest()


def _economies():
    # The web reader owns the ISO3/territory + XKX allowlist. Never infer
    # economy status from code length or from an incomplete list of aggregates.
    script = Path(__file__).resolve().parents[1] / "research" / "global_economy.js"
    matches = re.findall(r'const economies = new Set\(\("([A-Z ]+)"\)\.split\(" "\)\)', script.read_text())
    if len(matches) != 1 or not re.fullmatch(r"[A-Z]{3}( [A-Z]{3})*", matches[0]):
        raise ValueError("Cannot establish the Macro economy directory")
    return set(matches[0].split())


def _observations(pages, as_of, years):
    if not isinstance(pages, list) or len(pages) > len(wdi.INDICATORS):
        raise ValueError("Unexpected WDI snapshot")
    editions, cells, names = {}, {}, {}
    for page in pages:
        if not isinstance(page, list) or len(page) != 2 or not isinstance(page[0], dict):
            raise ValueError("Expected a WDI metadata and observation pair")
        meta, rows = page
        if (not isinstance(rows, list) or wdi._count(meta.get("sourceid")) != 2
                or wdi._count(meta.get("page")) != 1 or wdi._count(meta.get("pages")) != 1
                or wdi._count(meta.get("total")) != len(rows)
                or wdi._count(meta.get("per_page", len(rows))) < len(rows)):
            raise ValueError("Invalid WDI page metadata")
        updated = date.fromisoformat(meta["lastupdated"])
        indicator = rows[0]["indicator"]["id"]
        if (updated.isoformat() != meta["lastupdated"] or updated > as_of
                or indicator not in wdi.INDICATORS or indicator in editions):
            raise ValueError("Invalid WDI edition or duplicate series")
        editions[indicator] = updated
        # The publisher's normalize() uses today's rolling window. For an archive
        # validate against the supplied report year while retaining its domains.
        for row in rows:
            code, year, value = row["countryiso3code"], row["date"], row["value"]
            name = row["country"]["value"]
            key = code, indicator, year
            if (row["indicator"]["id"] != indicator or not re.fullmatch("[A-Z]{3}", code)
                    or not isinstance(name, str) or not 0 < len(name.strip()) <= 200
                    or names.setdefault(code, name.strip()) != name.strip()
                    or year not in years or int(year) >= updated.year or key in cells):
                raise ValueError("Invalid WDI identity, observation year or duplicate cell")
            wdi._check_value(indicator, value)
            cells[key] = "unreported" if value is None else "reported"
    return editions, cells, names


def _counts():
    return {"reported": 0, "unreported": 0, "absent": 0}


def coverage(path, as_of, detail=False):
    pages, digest = _load(path, wdi.MAX_BYTES)
    years = [str(y) for y in range(as_of.year - 10, as_of.year)]
    editions, observations, names = _observations(pages, as_of, years)
    allowed = _economies()
    codes = sorted(names.keys() & allowed)
    economies = {code: _counts() for code in codes}
    indicators, counts = {}, _counts()
    cells = {code: {} for code in codes}
    complete = {year: set(codes) for year in years}
    for indicator in wdi.INDICATORS:
        updated = editions.get(indicator)
        totals, by_year = _counts(), {year: _counts() for year in years}
        for code in codes:
            states = {}
            for year in years:
                state = observations.get((code, indicator, year), "absent")
                states[year] = state
                if state != "reported":
                    complete[year].discard(code)
                for summary in (totals, by_year[year], economies[code], counts):
                    summary[state] += 1
            if detail:
                cells[code][indicator] = states
        indicators[indicator] = {
            "updated": updated.isoformat() if updated else None,
            "older_than_90_days": (as_of - updated).days > 90 if updated else None,
            "counts": totals, "by_year": by_year,
        }
    result = {
        "as_of": as_of.isoformat(), "source": "World Bank WDI source 2", "sha256": digest,
        "original_releases_known": False, "excluded_codes": sorted(names.keys() - allowed),
        "directory_without_records": sorted(allowed - names.keys()),
        "economies_with_records": len(codes),
        "economies_with_values": sum(c["reported"] > 0 for c in economies.values()),
        "complete_economies": len(set.intersection(*complete.values())),
        "complete_by_year": {year: len(group) for year, group in complete.items()},
        "counts": counts, "economies": economies, "indicators": indicators,
    }
    if detail:
        result["cells"] = cells
    return result


def receipt_summary(path, as_of):
    packet, digest = _load(path, source_refresh.MAX_REPORT_SIZE)
    if not isinstance(packet, dict) or set(packet) != {"checked", "series"}:
        raise ValueError("Expected only public checked and series fields")
    checked, series = packet["checked"], packet["series"]
    if not re.fullmatch(r"20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?(?:Z|\+00:00)", checked):
        raise ValueError("Expected UTC receipt time")
    stamp = datetime.fromisoformat(checked)
    if stamp > datetime.now(timezone.utc) or stamp.date() > as_of:
        raise ValueError("Future receipt")
    providers = {metric: provider for provider, keys in source_refresh.PUBLIC.items() for metric in keys}
    if not isinstance(series, dict) or series.keys() - providers.keys():
        raise ValueError("Invalid public series")
    source_ids = {key: code for family in (source_refresh.LABOR, source_refresh.HOUSEHOLDS,
                                          source_refresh.FRED) for code, key in family.items()}
    source_ids.update(gdp="NIPA:T10101:1:Q", power="electricity/retail-sales:RES:US:price",
                      cme="DONKI:CME")
    metrics = {}
    for metric, provider in providers.items():
        rows = series.get(metric, [])
        if metric in series:
            source_refresh.validate_series(metric, rows, stamp.date())
            if len(rows) > 6:
                raise ValueError("Too many public observations")
        metrics[metric] = {
            "provider": provider, "source_id": source_ids[metric],
            "periods": [period for period, _ in rows],
            "published": (source_refresh.ACS_RELEASE.isoformat() if rows and provider == "Census" else None),
        }
    return {"checked": checked, "sha256": digest, "age_days": (as_of - stamp.date()).days,
            "series_with_values": len(series), "series": metrics}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--as-of", required=True, type=date.fromisoformat)
    parser.add_argument("--series", type=Path, help="Optional public checked/series JSON receipt")
    parser.add_argument("--detail", action="store_true", help="Include per-economy cell states")
    args = parser.parse_args()
    if args.as_of > source_refresh.TODAY:
        parser.error("Future report date")
    try:
        result = coverage(args.snapshot, args.as_of, args.detail)
        if args.series:
            result["receipt"] = receipt_summary(args.series, args.as_of)
    except (OSError, ValueError, TypeError, LookupError, RecursionError, ArithmeticError):
        parser.error("Invalid or unreadable Macro snapshot or public receipt")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
