"""Build a portable, local HTML research dashboard and a machine-readable CSV."""
from __future__ import annotations

import csv
import hashlib
import json
import math
import os
import re
import uuid
from datetime import date
from pathlib import Path

from .comparability import presentation_exclusions, reviewed_statement_matches
from .fx_publications import published_fx_reference
from .filing_notes import annual_notes, published_tables, with_period_starts
from .motor_trade import published_motor_trade
from .service_releases import published_service_releases
from .crude_trade import published_crude_trade
from .state_releases import published_state_releases
from .taiwan_trade import published_taiwan_trade
from .uk_trade import published_uk_trade
from .metrics import TAGS, annual_metrics
from .indicators import selection_indicators
from .model_checks import accounting_checks
from .strategies import evaluate


def read_prices(path: Path | None, as_of: str) -> dict[str, tuple[float, str]]:
    return read_cap_records(path, as_of)[0]


def read_cap_records(path: Path | None, as_of: str):
    """Select each cap and its evidence together, rejecting ambiguous dated inputs."""
    prices, details = {}, {}
    if path is None:
        return prices, details
    cutoff = date.fromisoformat(as_of)
    seen = {}
    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        if not reader.fieldnames or not {"ticker", "as_of", "market_cap_usd"} <= set(reader.fieldnames):
            raise ValueError("Price CSV requires ticker,as_of,market_cap_usd columns")
        if len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError("Duplicate price CSV columns")
        for row in reader:
            stamp = date.fromisoformat(row["as_of"] or "")
            if stamp > cutoff:
                continue
            ticker = (row["ticker"] or "").strip().upper()
            cap = float(row["market_cap_usd"] or "")
            if not ticker or not 0 < cap < float("inf"):
                raise ValueError("Price CSV contains an invalid ticker or market cap")
            item = {key: row.get(key) or None for key in (
                "source", "shares_date", "shares_filed", "accession", "filing_url",
                "price_date", "price_source", "split_source")}
            item["source"] = item["source"] or "Supplied market-cap input"
            item["estimated"] = {"true": True, "false": False}.get((row.get("estimated") or "").lower())
            for key in ("shares", "split_adjustment"):
                value = float(row[key]) if row.get(key) else None
                if value is not None and not 0 < value < float("inf"):
                    raise ValueError(f"Invalid {key} for {ticker}")
                item[key] = value
            for key in ("shares_date", "shares_filed", "price_date"):
                if item[key] and date.fromisoformat(item[key]) > stamp:
                    raise ValueError(f"{key} is later than the cap date for {ticker}")
            record = (cap, item)
            if seen.setdefault((ticker, stamp), record) != record:
                raise ValueError(f"Conflicting market-cap data for {ticker} on {stamp}")
            if ticker not in prices or stamp.isoformat() > prices[ticker][1]:
                prices[ticker] = cap, stamp.isoformat()
                details[ticker] = item
    return prices, details


def write_report_chunks(data: dict, output: Path, target_bytes: int = 1024 * 1024) -> dict:
    """Keep the public HTML small; bound each independent JSON asset by bytes."""
    if target_bytes < 512:
        raise ValueError("Report chunk target must be at least 512 bytes")
    directory = output.parent / f"{output.stem}-data"
    directory.mkdir(parents=True, exist_ok=True)
    build_id = data.get("financial_build_id", uuid.uuid4().hex)
    if not isinstance(build_id, str) or not re.fullmatch("[a-f0-9]{32}", build_id):
        raise ValueError("Invalid financial build identity")
    chunks, pending = [], []
    size = 0
    def flush():
        if not pending:
            return
        name = f"chunk-{len(chunks):04d}.json"
        raw = '{"build_id":' + json.dumps(build_id) + ',"rows":[' + ','.join(pending) + ']}'
        if len(raw.encode("utf-8")) > target_bytes:
            raise ValueError("Report data chunk exceeds its size budget")
        (directory / name).write_text(raw, encoding="utf-8")
        chunks.append({"path": f"{directory.name}/{name}", "count": len(pending)})
    for row in data["rows"]:
        text = json.dumps(row, ensure_ascii=True, separators=(",", ":"))
        row_size = len(text.encode("utf-8")) + 1
        if row_size + 128 > target_bytes:
            raise ValueError("A company record exceeds the report data size budget")
        if pending and size + row_size + 128 > target_bytes:
            flush()
            pending, size = [], 0
        pending.append(text)
        size += row_size
    flush()
    return dict(data, rows=[], row_chunks=chunks, row_count=len(data["rows"]), data_build_id=build_id)


def _filed_records(filename: str, as_of: str) -> list[dict]:
    """Public SEC research sets use the same exclusive date as the issuer report."""
    before = date.fromisoformat(as_of)
    records = json.loads(Path(__file__).with_name(filename).read_text(encoding="utf-8"))
    if not isinstance(records, list) or not records:
        raise ValueError("Expected a nonempty SEC disclosure list")
    eligible = []
    seen = set()
    for record in records:
        if not isinstance(record, dict):
            raise ValueError("Expected an SEC document")
        for field, pattern in (("cik", r"[0-9]{10}"), ("accession", r"[0-9]{10}-[0-9]{2}-[0-9]{6}"),
                               ("filed", r"[0-9]{4}-[0-9]{2}-[0-9]{2}"),
                               ("document", r"[A-Za-z0-9][A-Za-z0-9_-]{0,119}\.(?:htm|txt)")):
            if not isinstance(record.get(field), str) or not re.fullmatch(pattern, record[field]):
                raise ValueError(f"Invalid SEC {field}")
        key = (record["accession"], record["document"])
        if not int(record["cik"]) or not int(key[0][:10]) or not int(key[0][-6:]) or key in seen:
            raise ValueError("Invalid or duplicate SEC receipt")
        seen.add(key)
        if date.fromisoformat(record["filed"]) < before:
            eligible.append(record)
    return sorted(eligible, key=lambda r: (r["filed"], r["accession"], r["document"]))


def _issuer_capitalization(as_of: str) -> list[dict]:
    """Issuer supplements are an archive, independent of today's eligible stock list."""
    cutoff = date.fromisoformat(as_of)
    archive = json.loads(Path(__file__).with_name("issuer_capitalization.json").read_text(encoding="utf-8"))
    # Fixed, manually reviewed 8-K exhibits. A change to any source column,
    # including an earlier filed date, requires review before any cutoff runs.
    encoded = json.dumps(archive, sort_keys=True, separators=(",", ":")).encode()
    if hashlib.sha256(encoded).hexdigest() != "93845c231f0f1a13194f8f6dba31ef3d8490c4c982d7eda4f29745388d0c9a18":
        raise ValueError("Expected the reviewed capitalization archive")
    result = []
    for company in archive:
        rows = []
        for receipt in company["rows"]:
            filed = date.fromisoformat(receipt["filed"])
            if date.fromisoformat(receipt["period"]) > filed:
                raise ValueError("Capitalization period follows its filing")
            # Match the SEC report's exclusive filing cutoff, including same-day 8-Ks.
            if filed < cutoff:
                rows.append(receipt)
        if rows:
            result.append({**company, "rows": rows})
    return result


def _valuation_script(companies: list[dict]) -> str:
    """Include only eligible filing identities, even in the reader's reference table."""
    script = Path(__file__).with_name("valuation.js").read_text(encoding="utf-8")
    before, begin, body = script.partition("/*CAPITALIZATION_KEYS*/")
    approved, end, after = body.partition("/*END_CAPITALIZATION_KEYS*/")
    if not begin or not end:
        raise ValueError("Missing capitalization receipt table")
    # The reader also runs independently of the publisher. Check both copies
    # before filtering, rather than trusting IDs supplied by the report.
    reviewed = json.loads(approved)
    visible = set()
    for firm in companies:
        cik = firm["cik"]
        labels = [firm["name"], firm["otherClass"], firm["debtBasis"], firm["debtLabels"]]
        if cik in visible or reviewed.get(cik) != labels:
            raise ValueError("Unreviewed capitalization labels")
        visible.add(cik)
        for row in firm["rows"]:
            key = f"{cik}|{row['period']}|{row['filed']}|{row['accession']}|{row['page']}"
            amounts = [row.get(field) for field in (
                "shares", "price", "otherShares", "debtParts", "common", "other", "equity", "debt",
                "cash", "totalMarket", "enterprise", "summaryEquity", "summaryDebt", "summaryCash")]
            if key in visible or reviewed.get(key) != amounts:
                raise ValueError("Unreviewed capitalization receipt")
            visible.add(key)
    # Emit the independent reference copy and keep the script tag boundary intact.
    evidence = {key: reviewed[key] for key in sorted(visible)}
    return before + json.dumps(evidence, separators=(",", ":")).replace("<", "\\u003c") + after



def _residential_electricity(as_of: str) -> list[dict]:
    """Apply the source edition cutoff before serializing a report."""
    cutoff = date.fromisoformat(as_of)
    filename = Path(__file__).with_name("residential_electricity.json")
    editions = json.loads(filename.read_text(encoding="utf-8"))
    # The LEAD tabulation identifies the publication month only. The two
    # September prices were printed together in the November 2026 release.
    dates = {
        "lead": ("2025-01", "2025-02-01"),
        "acs": ("2025-09-11", "2025-09-11"),
        "bill": ("2025-10-07", "2025-10-07"),
        "price": ("2026-11-24", "2026-11-24"),
    }
    result = []
    for edition in editions:
        stamps = dates.pop(edition.get("key"), None)
        if stamps != (edition.get("published"), edition.get("available")):
            raise ValueError("Unexpected residential electricity release")
        if date.fromisoformat(edition["available"]) <= cutoff:
            result.append(edition)
    if dates:
        raise ValueError("Missing residential electricity edition")
    return result


def _fx_reference_archive(as_of: str) -> list[dict]:
    """Bind only reviewed publications available at the report cutoff."""
    return published_fx_reference(as_of)


def _agency_editions(resource: str, as_of: str, expected: tuple[str, ...]) -> list[dict]:
    """Package only dated publications that were available by the report cutoff."""
    editions = json.loads(Path(__file__).with_name(resource).read_text(encoding="utf-8"))
    cutoff = date.fromisoformat(as_of)
    if not isinstance(editions, list) or tuple(row["known"] for row in editions) != expected:
        raise ValueError(f"Unexpected editions in {resource}")
    eligible = []
    for edition in editions:
        known = date.fromisoformat(edition["known"])
        if date.fromisoformat(edition["issued"]) > known:
            raise ValueError(f"Publication after availability in {resource}")
        if known <= cutoff:
            eligible.append(edition)
    return eligible


def _nass_planting_archive(as_of: str) -> dict:
    """Only expose editions already available, including named reissue dates."""
    archive = json.loads(Path(__file__).with_name("nass_planting.json").read_text(encoding="utf-8"))
    cutoff = date.fromisoformat(as_of)
    for section, field in (("progress", "week"), ("releases", "issued")):
        eligible = []
        for entry in archive[section]:
            known = date.fromisoformat(entry["known"])
            if known < date.fromisoformat(entry[field]):
                raise ValueError("A USDA edition predates its reference period or release")
            if known <= cutoff:
                eligible.append(entry)
        archive[section] = eligible
    return archive


def _nass_corn_archive(as_of: str) -> dict:
    """Include only USDA editions public by the report date, even in page source."""
    archive = json.loads(Path(__file__).with_name("nass_corn.json").read_text(encoding="utf-8"))
    cutoff = date.fromisoformat(as_of)
    archive["releases"] = [edition for edition in archive["releases"]
                           if date.fromisoformat(edition["known"]) <= cutoff]
    archive["progress"] = [week for week in archive["progress"]
                           if date.fromisoformat(week["known"]) <= cutoff]
    return archive


def _sec_accession(value):
    # The first ten digits can identify a filing agent. They need not be
    # the issuer CIK, and the accession year can differ from the filing date.
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", value):
        return False
    return int(value[:10]) > 0 and int(value[-6:]) > 0


def _sec_receipt_cik(*records):
    """Return a canonical CIK, an empty string for legacy absence, or None for conflicts."""
    issuer = ""
    for record in records:
        if "cik" not in record:
            continue
        value = record["cik"]
        if type(value) is int and 0 < value < 10**10:
            value = str(value)
        if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,10}", value) or not int(value):
            return None
        value = value.zfill(10)
        if issuer and value != issuer:
            return None
        issuer = value
    return issuer


def _sec_annual_inputs(year, keys, as_of=None, owner=None):
    """Return one proved fiscal interval, source tags and issuer."""
    evidence = year.get("evidence", {})
    starts = year.get("period_starts")
    if not isinstance(evidence, dict) or (starts is not None and not isinstance(starts, dict)):
        return None
    sources, dates, tags = set(), set(), []
    try:
        end = date.fromisoformat(year["period_end"])
        if end.isoformat() != year["period_end"]:
            return None
        for key in keys:
            line = evidence.get(key)
            if not isinstance(line, dict) or line.get("tag") not in TAGS[key]:
                return None
            filed = date.fromisoformat(line.get("filed"))
            accession = line.get("accession")
            if (not _sec_accession(accession)
                    or filed.isoformat() != line["filed"] or filed < end
                    or (as_of is not None and line["filed"] >= as_of)
                    or line.get("end", year["period_end"]) != year["period_end"]
                    or line.get("unit", "USD") != "USD"
                    or line.get("currency", "USD") != "USD"
                    or line.get("taxonomy", "us-gaap") != "us-gaap"
                    or line.get("form", "10-K") not in ("10-K", "10-K/A")):
                return None
            sources.add((accession, filed))
            tags.append(line["tag"])
            retained = (starts or {}).get(key)
            source = line.get("start")
            if retained is not None and source is not None and retained != source:
                return None
            value = source if source is not None else retained
            # Legacy readers may inspect undated receipts. A cutoff or a
            # retained start map always requires a date for each operand.
            if value is None and starts is None and as_of is None:
                dates.add(None)
                continue
            start = date.fromisoformat(value)
            if value != start.isoformat() or not 350 <= (end - start).days + 1 <= 380:
                return None
            dates.add(start)
    except (KeyError, ValueError, TypeError):
        return None
    issuer = _sec_receipt_cik(owner or {}, year, *(evidence[key] for key in keys))
    if issuer is None or len(sources) != 1 or len(dates) != 1:
        return None
    start = dates.pop()
    if not reviewed_statement_matches(issuer, year, keys, start, as_of):
        return None
    return start, end, tags, issuer


def _sec_scan_cash_basis(cik, history, as_of):
    """Consecutive SEC cash receipts for reweighting, never a saved score.

    The two tags are fixed in TAGS. Keep both USD operands so a reader
    can distinguish zero, missing, signed and unmatched cash outlays.
    """
    records = []
    years = history[:5]
    newer_start = None
    for period in years:
        if not isinstance(period, dict):
            break
        proved = _sec_annual_inputs(period, ("operating_cash", "capex"), as_of, {"cik": cik})
        if proved is None:
            break
        start, end, tags, issuer = proved
        if (issuer != cik or tags != ["NetCashProvidedByUsedInOperatingActivities",
                                      "PaymentsToAcquirePropertyPlantAndEquipment"]
                or (newer_start and (newer_start - end).days != 1)):
            break
        values = period.get("values")
        if not isinstance(values, dict):
            break
        cash, payment, result = (values.get(key) for key in ("operating_cash", "capex", "free_cash_flow"))
        if (not all(type(n) in (int, float) and abs(n) <= 2**53 - 1 for n in (cash, payment, result))
                or payment < 0 or cash - payment != result):
            break
        receipt = period["evidence"]["operating_cash"]
        records.append(dict(start=start.isoformat(), end=end.isoformat(), accession=receipt["accession"],
                            filed=receipt["filed"], cash=cash, payment=payment))
        newer_start = start
    return dict(cik=cik, count=len(years), periods=records)


def _disputed_filing_days(years, as_of):
    """One accession cannot have two distinct, already public filing days."""
    anchors = {}
    conflicts = set()
    for year in years:
        evidence = year.get("evidence")
        if not isinstance(evidence, dict):
            continue
        for line in evidence.values():
            if not isinstance(line, dict) or not _sec_accession(line.get("accession")):
                continue
            accession, filed = line["accession"], line.get("filed")
            try:
                day = date.fromisoformat(filed)
                if filed != day.isoformat() or filed < year["period_end"] or (as_of and filed >= as_of):
                    continue
            except (TypeError, KeyError, ValueError):
                continue
            if anchors.setdefault(accession, filed) != filed:
                conflicts.add(accession)
    return conflicts


def _sec_comparison_omissions(metrics, as_of=None, *, changes=None):
    """Exclude unsupported comparisons, while keeping separately reported values."""
    omit = set()
    years = metrics.get("history", [])
    if not years:
        return omit

    conflicts = _disputed_filing_days(years, as_of)

    def inputs(year, keys):
        if as_of is not None:
            values = year.get("values", {})
            for key in keys:
                value = values.get(key)
                if type(value) not in (int, float) or not math.isfinite(value):
                    return None
        period = _sec_annual_inputs(year, keys, as_of, metrics)
        if period and conflicts and any(year["evidence"][k]["accession"] in conflicts for k in keys):
            return None
        # An old tag-only comparison can be inspected without amounts.
        # An actual numeric result always needs a known fiscal start.
        if period and period[0] is None and all(k in year["values"] for k in keys):
            return None
        return period

    def compatible(*keys):
        return inputs(years[0], keys) is not None

    def adjacent(new, old):
        if not new or not old:
            return False
        start, end, tags, cik = new
        _, prior_end, prior_tags, prior_cik = old
        return (cik == prior_cik and tags == prior_tags and 350 <= (end - prior_end).days <= 380
                and (start is None or (start - prior_end).days == 1))

    def comparisons(*keys, limit=2):
        periods = [inputs(h, keys) for h in years[:limit]]
        return [adjacent(new, old) for new, old in zip(periods, periods[1:])]

    breaks = presentation_exclusions(_sec_receipt_cik(metrics), years, as_of)
    if changes is not None:
        changes.update(breaks)
    omit.update(breaks)
    current = years[0]["values"]
    for key, factor in (("gross_profit", "gross_margin"), ("net_income", "net_margin"),
                        ("operating_income", "operating_margin"), ("capex", "capex_intensity")):
        if not compatible("revenue", key):
            omit.add(factor)
    if (current.get("capex") or 0) < 0:
        omit.add("capex_intensity")
    if not compatible("revenue"):
        omit.update(("ev_sales", "asset_turnover"))
    if not compatible("net_income"):
        omit.update(("earnings_yield", "pe", "return_on_assets"))
    if not compatible("operating_cash", "net_income"):
        omit.add("cash_conversion")
    if not compatible("operating_income", "pretax_income", "tax_expense"):
        omit.update(("roic", "roic_estimate"))
    if (not compatible("operating_income", "depreciation_amortization")
            or (current.get("depreciation_amortization") or 0) < 0):
        omit.update(("ebitda_margin", "debt_ebitda", "ev_ebitda", "ebitda_yield"))
    if not compatible("net_income", "depreciation_amortization"):
        omit.add("ffo_proxy")
    if not any(comparisons("net_income", "depreciation_amortization")):
        omit.add("ffo_growth")

    if not compatible("revenue", "operating_cash", "capex"):
        omit.add("fcf_margin")
    cash_pairs = comparisons("operating_cash", "capex", limit=5)
    if not cash_pairs or not cash_pairs[0]:
        omit.add("fcf_growth_1y")
    if len(cash_pairs) < 2 or not all(cash_pairs):
        omit.add("fcf_consistency")

    # Each secondary signal stands on its own annual evidence. A valid sales
    # comparison says nothing about the duration of the cash or income lines.
    for key in ("operating_cash", "operating_income", "net_income"):
        if not any(comparisons(key)):
            omit.add(key + "_growth")
    margins = comparisons("revenue", "operating_income", limit=5)
    if not margins or not margins[0]:
        omit.add("operating_margin_change")
    if len(margins) < 2 or not all(margins):
        omit.add("operating_margin_stability")
    sales = comparisons("revenue", limit=6)
    if not sales or not sales[0]:
        omit.update(("revenue_growth", "revenue_growth_1y"))
    for length in (3, 5):
        if len(sales) < length or not all(sales[:length]):
            omit.add(f"revenue_cagr_{length}y")
    if len(sales) < 3 or not all(sales):
        omit.add("revenue_growth_consistency")
    return omit


def _sec_cash_view(metrics, trailing, as_of=None):
    """Keep raw reported cash lines and publish only supported derivations."""
    def negative_payment(values):
        payment = values.get("capex")
        return payment is not None and payment < 0

    def paired(receipts):
        if not isinstance(receipts, (tuple, list)) or len(receipts) != 2:
            return False
        cash, payment = receipts
        return (isinstance(cash, dict) and isinstance(payment, dict)
                and cash.get("tag") == "NetCashProvidedByUsedInOperatingActivities"
                and payment.get("tag") == "PaymentsToAcquirePropertyPlantAndEquipment"
                and _sec_accession(cash.get("accession")) and cash["accession"] == payment.get("accession")
                and bool(cash.get("filed")) and cash["filed"] == payment.get("filed")
                and _sec_receipt_cik(metrics, cash, payment) is not None
                and all(cash.get(k) is None or payment.get(k) is None or cash[k] == payment[k]
                        for k in ("start", "end", "unit")))

    def unsupported(period):
        values, evidence = period["values"], period.get("evidence", {})
        if negative_payment(values):
            return True
        if values.get("free_cash_flow") is None:
            return False
        return (_sec_annual_inputs(period, ("operating_cash", "capex"), as_of, metrics) is None
                or not paired([evidence.get("operating_cash"), evidence.get("capex")])
                or values.get("operating_cash") is None or values.get("capex") is None
                or values["operating_cash"] - values["capex"] != values["free_cash_flow"])

    def published(values, omit):
        return {**values, "free_cash_flow": None} if omit else values

    history = metrics.get("history", [])
    affected = [unsupported(period) for period in history]
    current = unsupported(metrics) or any(
        bad and period["period_end"] == metrics["period_end"]
        for period, bad in zip(history, affected))
    prior = negative_payment(metrics["prior"]) or any(
        bad and period["period_end"] == metrics.get("prior_end")
        for period, bad in zip(history, affected))
    omit = set()
    if current:
        omit.update(("free_cash_flow", "free_cash_flow_yield", "fcf_margin", "fcf_yield",
                     "fcf_growth_1y", "fcf_consistency"))
    if prior:
        omit.add("fcf_growth_1y")
    if any(affected[:5]):
        omit.add("fcf_consistency")
    if trailing.get("status") == "available":
        sources = trailing.get("evidence") or {}
        invalid = [role for role in ("current", "prior") if not paired(sources.get(role))]
        invalid_base = current and trailing.get("annual_end") == metrics.get("period_end")
        if invalid_base or invalid:
            reason = ("negative_annual_payment" if invalid_base and negative_payment(metrics["values"])
                      else "incompatible_cash_receipts")
            trailing = {**trailing, "status": "unavailable", "reason": reason,
                        "free_cash_flow": None}
            for role in invalid:
                trailing[role + "_ytd_fcf"] = None
    if not omit and not any(affected):
        return metrics, trailing, omit
    view = {**metrics, "values": published(metrics["values"], current),
            "prior": published(metrics["prior"], prior),
            "history": [{**p, "values": published(p["values"], bad)}
                        for p, bad in zip(history, affected)]}
    return view, trailing, omit


def _sec_sales_observations(db, cik, as_of, periods):
    """Read each issuer once using the (cik, tag, filed_date) index."""
    tags = (*TAGS["revenue"], *TAGS["operating_income"], *TAGS["net_income"])
    ends = {p["period_end"]: {} for p in periods}
    income, rejected = set(), set()
    query = (
        "SELECT tag, start_date, end_date, filed_date, accession, form, value_json "
        "FROM financial_facts WHERE cik=? AND taxonomy='us-gaap' AND unit='USD' "
        f"AND tag IN ({','.join('?' for _ in tags)}) AND filed_date<? "
        f"AND end_date IN ({','.join('?' for _ in ends)}) AND form IN ('10-K','10-K/A')"
    )
    for row in db.execute(query, (cik, *tags, as_of, *ends)):
        tag, start, end, filed, accession, form, raw = row
        if tag not in TAGS["revenue"]:
            income.add((tag, start, end, filed, accession, form))
            continue
        try:
            first, last, known = map(date.fromisoformat, (start, end, filed))
            if ((start, end, filed) != (first.isoformat(), last.isoformat(), known.isoformat())
                    or last > known or not _sec_accession(accession)
                    or not 330 <= (last - first).days <= 380):
                continue
        except (TypeError, ValueError):
            continue
        try:
            amount = json.loads(raw)
            if type(amount) not in (int, float) or not math.isfinite(amount):
                raise ValueError("Invalid sales amount")
        except (TypeError, ValueError, OverflowError):
            rejected.add((tag, end, filed, accession))
            continue
        # Frame labels can repeat a fact. A difference in scope, dates or value matters.
        key = (filed, accession, tag, form, start, amount)
        ends[end][key] = dict(cik=cik, taxonomy="us-gaap", unit="USD", tag=tag, start=start,
                              end=end, filed=filed, accession=accession, form=form, value=amount)
    observations = {end: [facts[k] for k in sorted(facts, reverse=True)] for end, facts in ends.items()}
    return observations, income, rejected


def _sec_sales_view(db, cik, as_of, periods):
    """Resolve competing scopes only along a corroborated comparative statement."""
    if not periods or not any("revenue" in p["values"] for p in periods):
        return periods
    observations, income, rejected = _sec_sales_observations(db, cik, as_of, periods)

    def edition(line):
        return line["accession"], line["filed"], line["form"]

    def corroborated(period, facts, newer, first):
        # Only an unambiguous current Revenues line can start the chain.
        # Use the same filing and duration as both income lines throughout.
        latest = [f for f in facts if f["filed"] == facts[0]["filed"]]
        revenues = [f for f in latest if f["tag"] == "Revenues"]
        if (len(revenues) != 1 or len({edition(f) for f in latest}) != 1
                or (first and len(latest) != 1)):
            return None
        candidate = revenues[0]
        stamp = tuple(candidate[key] for key in ("start", "end", "filed", "accession", "form"))
        if any((tag, *stamp) not in income for tag in ("OperatingIncomeLoss", "NetIncomeLoss")):
            return None
        year = {**period, "evidence": {**period["evidence"], "revenue": candidate}}
        if (not _sec_annual_inputs(period, ("revenue",), as_of, {"cik": cik})
                or not _sec_annual_inputs(year, ("revenue", "operating_income", "net_income"),
                                          as_of, {"cik": cik})):
            return None
        if first:
            return candidate
        # A recast with different amounts or intervals cannot independently
        # establish that competing tags describe the same statement scope.
        if len({(f["value"], f["start"]) for f in facts if f["tag"] == "Revenues"}) > 1:
            return None
        if (not newer or newer["filed"] < candidate["filed"]
                or (date.fromisoformat(newer["start"]) - date.fromisoformat(candidate["end"])).days != 1):
            return None
        # The older edition must also show the already proved adjacent column.
        # This prevents switching to an unrelated vintage or crossing a recast.
        overlap = [f for f in observations[newer["end"]]
                   if f["tag"] == candidate["tag"] and edition(f) == edition(candidate)]
        if (len(overlap) != 1 or overlap[0]["start"] != newer["start"]
                or overlap[0]["value"] != newer["value"]):
            return None
        return candidate

    output, newer, editions = [], None, set()
    for index, period in enumerate(periods):
        facts = observations[period["period_end"]]
        selected = period["evidence"].get("revenue")
        if not facts or not selected:
            newer = None
            output.append(period)
            continue
        different = (len({f["tag"] for f in facts}) > 1
                     and len({(f["start"], f["value"]) for f in facts}) > 1)
        # A contradictory duplicate cannot become a signed statement total.
        duplicate = (len({(f["accession"], f["tag"]) for f in facts}) != len(facts)
                     or any((f["tag"], f["end"], f["filed"], f["accession"]) in rejected for f in facts))
        # A missing comparative total cannot turn an earlier, different tag
        # into the sales line for an otherwise superseding statement.
        superseded = (selected["tag"] != "Revenues" and any(
            selected["filed"] < filed and
            all(period["evidence"].get(k, {}).get("accession") == accession
                for k in ("operating_income", "net_income"))
            for accession, filed in editions))
        newer = (None if duplicate or (index == 0 and different)
                 else corroborated(period, facts, newer, index == 0))
        if newer:
            editions.add((newer["accession"], newer["filed"]))
        if not different and not duplicate and not superseded:
            output.append(period)
            continue
        values, evidence, starts = (dict(period[k]) for k in ("values", "evidence", "period_starts"))
        if newer:
            values["revenue"] = newer["value"]
            evidence["revenue"] = {k: newer[k] for k in ("tag", "filed", "accession")}
            starts["revenue"] = newer["start"]
        else:
            values.pop("revenue", None)
            evidence.pop("revenue", None)
            starts.pop("revenue", None)
        review = {"status": "aligned" if newer else "withheld",
                  "reason": "comparative_edition" if newer else "unresolved_scope",
                  "observations": facts}
        output.append({**period, "values": values, "evidence": evidence,
                       "period_starts": starts, "revenue_review": review})
    return output


def _sec_annual_view(db, cik, as_of, metrics, trailing):
    """Use the same retained fiscal dates for screening and publication."""
    periods = with_period_starts(db, cik, metrics["history"], as_of)
    from .annual_source_review import bind_annual_observations

    periods = _sec_sales_view(db, cik, as_of, periods)
    periods = bind_annual_observations(db, cik, as_of, periods)
    current_starts = periods[0]["period_starts"] if periods else {}
    retained = {**metrics, "cik": _sec_receipt_cik({"cik": cik}, metrics),
                "history": periods, "period_starts": current_starts}
    if periods:
        retained.update(values=periods[0]["values"], evidence=periods[0]["evidence"])
        retained["missing"] = [key for key in TAGS if key not in retained["values"]]
        if ({"operating_cash", "capex"}.intersection(periods[0].get("annual_exclusions", {}))
                and trailing.get("status") == "available"):
            trailing = {**trailing, "status": "unavailable", "reason": "incompatible_cash_receipts",
                        "operating_cash": None, "capex": None, "free_cash_flow": None}
    if len(periods) > 1:
        retained["prior"] = periods[1]["values"]
    from .trailing_publication import published_trailing

    view, trailing, omit = _sec_cash_view(retained, trailing, as_of)
    trailing = published_trailing(db, cik, as_of, view, trailing)
    changes = {}
    omit.update(_sec_comparison_omissions(view, as_of, changes=changes))
    if changes:
        view["comparison_exclusions"] = changes
    return view, trailing, omit


def _sec_issuer_snapshot(db, snapshot_id):
    return bool(db.execute(
        "SELECT 1 FROM listing_observations WHERE snapshot_id=? AND classification='sec_issuer'",
        (snapshot_id,)).fetchone())


def build_report(db, output: Path, as_of: str, price_csv: Path | None = None,
                 sic_prefix: str | None = None, *, external_data: bool = False) -> dict:
    as_of = date.fromisoformat(as_of).isoformat()
    if sic_prefix and (not sic_prefix.isdigit() or len(sic_prefix) > 4):
        raise ValueError("SIC prefix must have 1-4 digits")
    snapshot = db.execute("SELECT * FROM listing_snapshots ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Run sync-tickers and build-universe before research-report")
    prices, cap_details = read_cap_records(price_csv, as_of)
    from .metrics import trailing_metrics
    from .filing_view import latest_quarterly_filing
    from .massive import read_eod
    daily_prices = read_eod(output.parent.parent / "raw" / "market" / "massive-eod.json", as_of)
    # refresh staging and exports both sit immediately below the configured data root.
    quotes = daily_prices["prices"] if daily_prices else {}
    query = ("SELECT l.ticker,l.exchange,l.security_name,l.cik,i.sic "
             "FROM listing_observations l JOIN issuers i ON i.cik=l.cik "
             "WHERE l.snapshot_id=? AND l.classification IN ('candidate_common','sec_issuer')")
    params = [snapshot["snapshot_id"]]
    if sic_prefix:
        query += " AND i.sic LIKE ?"
        params.append(sic_prefix + "%")
    query += " ORDER BY l.ticker,l.exchange"
    rows = db.execute(query, params).fetchall()
    # Prefer the latest reproducible percentile run for each lens at this exact
    # cutoff and listing snapshot. Old V1 heuristics remain visible if no run exists.
    from .screening import calculate_factors, classify_business, recent_event_filings
    from .model import _assumptions
    from .sector_models import model_spec
    saved = {}
    screen_configs = {}
    run_ids = {}
    unavailable_strategies = {}
    runs = db.execute("SELECT strategy,run_id,config_json FROM screen_runs WHERE as_of=? "
                      "AND snapshot_id=? ORDER BY created_at DESC,run_id DESC",
                      (as_of, snapshot["snapshot_id"])).fetchall()
    seen = set()
    for run in runs:
        name = run["strategy"]
        if name in seen:
            continue
        seen.add(name)
        config = json.loads(run["config_json"])
        screen_configs[name] = config["strategy"]
        unavailable_strategies.update(config.get("unavailable_strategies", {}))
        run_ids[name] = run["run_id"]
        saved[name] = {(r["ticker"], r["exchange"]): r for r in db.execute(
            "SELECT s.ticker,s.exchange,r.score,r.rank,r.exclusion_reason,"
            "r.peer_cohort,r.components_json FROM screen_results r "
            "JOIN securities s ON s.security_id=r.security_id WHERE r.run_id=?", (run["run_id"],))}
    for name in ("quality", "growth", "value"):
        screen_configs.setdefault(name, {})
    from .sec_market_caps import select_shares
    issuer_mode = _sec_issuer_snapshot(db, snapshot["snapshot_id"])
    shares = {}
    cache = {}
    filing_cache = {}
    results = []
    financial_histories = {}
    stale_screens = set()
    from .providers import read_snapshot
    fmp_research = read_snapshot(output.parent.parent / "raw" / "market" / "fmp-research.json", hours=36)
    history_snapshot = read_snapshot(output.parent.parent / "raw" / "market" / "massive-history.json", hours=36)
    history_series = history_snapshot.get("series", {}) if history_snapshot.get("as_of") == as_of else {}
    if not isinstance(history_series, dict):
        history_series = {}
    for listing in rows:
        cik = listing["cik"]
        if cik not in cache:
            metrics = annual_metrics(db, cik, as_of)
            trailing = trailing_metrics(db, cik, as_of, metrics)
            if issuer_mode:
                cache[cik] = _sec_annual_view(db, cik, as_of, metrics, trailing)
            else:
                cache[cik] = metrics, trailing, set()
            filing_cache[cik] = latest_quarterly_filing(db, cik, as_of)
            if issuer_mode:
                record, _ = select_shares(db, cik, as_of, max_age=180)
                if record:
                    accession = record["accession"]
                    record["filing_url"] = (f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/"
                                            f"{accession.replace('-', '')}/{accession}-index.htm")
                    shares[cik] = record
        metrics, trailing, omit_components = cache[cik]
        cap, cap_date = prices.get(listing["ticker"], (None, None))
        event_evidence = recent_event_filings(db, cik, as_of)
        # evaluate prefers cash growth and falls back to operating income.
        # Remove ineligible bases first so the fallback is independently scored.
        prior = {k: v for k, v in metrics["prior"].items() if k + "_growth" not in omit_components}
        screens = evaluate({**metrics, "prior": prior}, cap, cap_date, as_of, listing["sic"] or "")
        # Filter fresh inputs first. Check recorded runs against the same
        # statement scope before publishing their scores and ranks.
        selection = selection_indicators(metrics, cap, cap_date, as_of)
        if omit_components:
            for field in omit_components.intersection(selection["values"]):
                selection["values"][field] = None
            for screen in screens.values():
                signals = screen["signals"]
                invalid = omit_components.intersection(signals)
                if invalid:
                    if screen["score"] is None or any(signals[field] is not None for field in invalid):
                        screen.update(score=None, reason="incompatible_filing_inputs")
                    for field in invalid:
                        signals[field] = None
        for name in saved:
            screens.setdefault(name, {"score": None, "reason": "screen_not_run", "signals": {}})
        # An older run may still contain a segment-based value. Keep its score
        # and rank but never offer that stale component to scenario reweighting.
        check_sales = saved and any(p.get("revenue_review") for p in metrics.get("history", []))
        disputed = saved and issuer_mode and any(
            "conflicting_annual_observations" in period.get("annual_exclusions", {}).values()
            for period in metrics.get("history", []))
        current_factors = calculate_factors(metrics, cap) if check_sales or (saved and issuer_mode) else {}
        for name, recorded in saved.items():
            outcome = recorded.get((listing["ticker"], listing["exchange"]))
            if outcome is None:
                continue
            # A recorded score and rank stay tied to the saved run. Its
            # unsupported components must not become fresh scenario inputs.
            components = json.loads(outcome["components_json"])
            if components.keys() & metrics.get("comparison_exclusions", {}).keys():
                stale_screens.add(name)
            # A stored rank remains in the original run. Do not present it
            # as an eligible current score when its basis is now disputed.
            contested = set()
            if disputed:
                contested = {factor for factor, component in components.items()
                             if factor in omit_components or current_factors.get(factor) is None
                             or component.get("value") != current_factors[factor]}
                for factor in contested:
                    components.pop(factor)
            for factor in omit_components:
                components.pop(factor, None)
            if issuer_mode:
                for factor in ("fcf_consistency", "fcf_growth_1y"):
                    if factor in components and (current_factors.get(factor) is None or
                                                 components[factor].get("value") != current_factors[factor]):
                        components.pop(factor)
            if check_sales:
                for factor in ("revenue_growth_1y", "revenue_cagr_3y", "revenue_cagr_5y",
                               "operating_margin_stability"):
                    if factor in components and components[factor].get("value") != current_factors.get(factor):
                        components.pop(factor)
            screens[name].update({"score": outcome["score"],
                                  "reason": outcome["exclusion_reason"] or "screened",
                                  "rank": outcome["rank"], "peer_cohort": outcome["peer_cohort"],
                                  "components": components,
                                  "run_id": run_ids[name]})
            if contested:
                screens[name].update(score=None, rank=None, reason="conflicting_annual_observations")
        category = classify_business(listing["sic"] or "", listing["security_name"], metrics["values"].get("revenue"))
        model = {"reason": "Recent annual revenue, operating income and free cash flow are required"}
        values = dict(metrics["values"])
        if ((category == "operating" and "ebitda_margin" in omit_components)
                or (category == "reit" and "ffo_proxy" in omit_components)):
            values.pop("depreciation_amortization", None)
        prior_revenue = metrics["prior"].get("revenue")
        if ("revenue_growth" not in omit_components and prior_revenue and prior_revenue > 0
                and values.get("revenue") is not None):
            values["revenue_growth"] = values["revenue"] / prior_revenue - 1
        fresh_financials = (metrics["period_end"] and
                            0 <= (date.fromisoformat(as_of) - date.fromisoformat(metrics["period_end"])).days <= 540)
        if not fresh_financials:
            model = {"reason": "Recent annual SEC facts are required for a model"}
        elif category != "operating":
            model = model_spec(category, values, {} if "ffo_growth" in omit_components else metrics["prior"])
        elif (all(values.get(k) is not None for k in ("revenue", "operating_income", "free_cash_flow"))
              and values["revenue"] > 0 and "operating_margin" not in omit_components):
            try:
                defaults, warnings = _assumptions(values, None)
            except ValueError as error:
                model = {"reason": "Generic DCF inputs need review: " + str(error)}
            else:
                model = {"model_type": "operating_dcf", "defaults": defaults, "warnings": warnings}
        financial_histories[cik] = metrics.get("history", [])
        results.append({"fmp_research": fmp_research.get("companies",{}).get(listing["ticker"]), "accounting_checks": accounting_checks(metrics["values"]), "selection": selection, "trailing": trailing, "quarterly_filing": filing_cache[cik], "category": category, "model": model,"ticker": listing["ticker"], "name": listing["security_name"],
                        "exchange": listing["exchange"], "cik": cik, "sic": listing["sic"] or "",
                        "period_end": metrics["period_end"], "prior_end": metrics["prior_end"],
                        "market_price": quotes.get(listing["ticker"]),
                        "published_price_history": history_series.get(listing["ticker"]),
                        "metrics": metrics["values"], "history_path": f"{output.stem}-financials/{cik}.json", "missing": metrics["missing"],
                        "evidence": metrics["evidence"], "event_evidence": event_evidence,
                        "reported_shares": shares.get(cik), "market_cap_usd": cap, "market_cap_provenance": cap_details.get(listing["ticker"]),
                        "market_cap_date": cap_date, "screens": screens})
        if issuer_mode and financial_histories[cik]:
            results[-1]["period_starts"] = financial_histories[cik][0].get("period_starts", {})
            for key in ("annual_sources", "annual_exclusions"):
                if key in financial_histories[cik][0]:
                    results[-1][key] = financial_histories[cik][0][key]
            if (selection["values"].get("fcf_consistency") is not None or
                    any({"fcf_consistency", "fcf_growth_1y"}.intersection(screen.get("components") or {})
                        for screen in screens.values())):
                results[-1]["cash_basis"] = _sec_scan_cash_basis(cik, financial_histories[cik], as_of)
            if metrics.get("comparison_exclusions"):
                results[-1]["comparison_exclusions"] = metrics["comparison_exclusions"]
            if "revenue_review" in financial_histories[cik][0]:
                results[-1]["revenue_review"] = financial_histories[cik][0]["revenue_review"]
    # One contaminated component can affect the peer distribution and the
    # global ranking. Never rewrite the stored run. A fresh screen excludes
    # the unsupported operands before calculating any peer percentiles.
    for name in stale_screens:
        for row in results:
            screen = row["screens"][name]
            if screen.get("run_id") == run_ids[name]:
                screen.update(score=None, rank=None, components={}, reason="changed_statement_scope")
    output.parent.mkdir(parents=True, exist_ok=True)
    strategy_names = list(dict.fromkeys([*screen_configs, *unavailable_strategies]))
    score_method = {name: ("percentile" if name in saved else "v1_heuristic")
                    for name in strategy_names if name not in unavailable_strategies}
    for name in ("quality", "growth", "value"):
        score_method.setdefault(name, "v1_heuristic")
    financial_dir = output.parent / f"{output.stem}-financials"
    financial_dir.mkdir(parents=True, exist_ok=True)
    # Multiple SEC editions in one UTC day can share a ticker map. Reuse
    # the report's chunk identity to distinguish their annual responses.
    financial_build_id = uuid.uuid4().hex if issuer_mode else None
    for cik, history in financial_histories.items():
        if not cik.isdigit():
            raise ValueError("Invalid financial history CIK")
        packet = {"as_of": as_of, "snapshot_id": snapshot["snapshot_id"], "cik": cik, "history": history}
        if issuer_mode:
            packet["build_id"] = financial_build_id
            notes = annual_notes(db, cik, history, as_of)
            if notes:
                packet["annual_notes"] = notes
        (financial_dir / f"{cik}.json").write_text(
            json.dumps(packet, ensure_ascii=True, separators=(",", ":")), encoding="utf-8")
    filing_index = {cik: {item["accession"]: item["primary_document"]}
                    for cik, item in filing_cache.items()
                    if item.get("status") == "available" and item.get("primary_document")}
    for row in results:
        proof = row.get('market_cap_provenance') or {}
        accession = proof.get('accession')
        if not accession:
            continue
        source = db.execute("SELECT primary_document FROM filings WHERE cik=? AND accession=?",
                            (row['cik'], accession)).fetchone()
        if source and source['primary_document']:
            filing_index.setdefault(row['cik'], {})[accession] = source['primary_document']
    (output.parent / "filing-index.json").write_text(
        json.dumps({"snapshot_id": snapshot["snapshot_id"], "filings": filing_index}, separators=(",", ":")),
        encoding="utf-8")
    from .fred import read_fred_snapshot
    macro = read_fred_snapshot(output.parent.parent / "raw" / "macro" / "fred.json", hours=36)
    from .news import attach_authorized_articles, read_news
    news_dir = output.parent.parent / "raw" / "market"
    news = read_news(news_dir / "news.json" if (news_dir / "news.json").exists() else news_dir / "massive-news.json")
    news = attach_authorized_articles(news, news_dir / "authorized-articles.json")
    benchmark_prices = {ticker: daily_prices["prices"].get(ticker) for ticker in ("SPY", "QQQ", "DIA", "IWM")} if daily_prices else {}
    from .market_questions import market_evidence
    market_packet = market_evidence(as_of, snapshot["snapshot_id"], macro, benchmark_prices, news)
    (output.parent / "market-evidence.json").write_text(
        json.dumps(market_packet, ensure_ascii=True, separators=(",", ":")), encoding="utf-8")
    from .massive import read_price_status
    build_commit = os.getenv("GITHUB_SHA", "")
    if len(build_commit) != 40 or any(c not in "0123456789abcdef" for c in build_commit.lower()):
        build_commit = None
    data = {"provider_pilots": [], "relationship_pilot": {"status":"unavailable"}, "build_commit": build_commit, "history_status": {"status": history_snapshot.get("status"), "available": len(history_series), "requested": len(history_snapshot.get("symbols", [])), "retrieved_at_utc": history_snapshot.get("retrieved_at_utc")}, "price_refresh": read_price_status(news_dir / "massive-status.json", as_of), "extended_research": {"status":fmp_research.get("status"),"symbols":fmp_research.get("symbols",[]),"calendar":fmp_research.get("calendar",{}),"additional_calendars":fmp_research.get("additional_calendars",{}),"retrieved_at_utc":fmp_research.get("retrieved_at_utc")}, "macro": macro, "news": news, "benchmark_prices": benchmark_prices, "market_evidence": market_packet, "as_of": as_of, "snapshot_id": snapshot["snapshot_id"],
            "nasdaq_file_time": snapshot["nasdaq_file_time"],
            "other_file_time": snapshot["other_file_time"], "price_source": str(price_csv) if price_csv else None,
            "score_method": score_method, "run_ids": run_ids, "screen_configs": screen_configs,
            "strategy_catalog": {name: spec.get("description", name.replace("_", " ").title())
                                 for name, spec in screen_configs.items()},
            "unavailable_strategies": unavailable_strategies, "rows": results}
    # Generated files identify their issuer even when several reports share a snapshot.
    data["financial_history_root"] = financial_dir.name
    if issuer_mode:
        data["financial_build_id"] = financial_build_id
    data["offer_receipts"] = _filed_records("offer_receipts.json", as_of)
    data["filing_languages"] = _filed_records("filing_language_sources.json", as_of)
    data["digital_asset_filings"] = _filed_records("digital_asset_filings.json", as_of)
    data["issuer_relationships"] = _filed_records("issuer_relationships.json", as_of)
    data["filing_events"] = _filed_records("filing_events.json", as_of)
    data["issuer_debt_series"] = _filed_records("issuer_debt_series.json", as_of)
    data["venue_volume_reports"] = _filed_records("venue_volume_reports.json", as_of)
    data["board_elections"] = _filed_records("board_elections.json", as_of)
    data["eps_disclosures"] = _filed_records("eps_disclosures.json", as_of)
    data["disclosed_patents"] = _filed_records("disclosed_patents.json", as_of)
    data["segment_recasts"] = _filed_records("segment_recasts.json", as_of)
    data["restatement_receipts"] = _filed_records("restatement_receipts.json", as_of)
    data["disclosure_cases"] = _filed_records("disclosure_cases.json", as_of)
    data["residential_electricity"] = _residential_electricity(as_of)
    if issuer_mode:
        data["sec_issuers"] = len(cache)
        if not sic_prefix:
            from .directory_publication import public_directory
            earlier = public_directory(db, snapshot, as_of, results)
            if earlier:
                data["directory_reference"] = earlier
        data["fx_reference"] = _fx_reference_archive(as_of)
        data["issuer_capitalization"] = _issuer_capitalization(as_of)
        data["motor_trade"] = published_motor_trade(as_of)
        data["crude_trade"] = published_crude_trade(as_of)
        data["state_releases"] = published_state_releases(as_of)
        data["taiwan_trade"] = published_taiwan_trade(as_of)
        data["uk_trade"] = published_uk_trade(as_of)
        data["service_releases"] = published_service_releases(as_of)
        # Oct 2025 is a comparison printed in the Dec 2026 issue, not an earlier vintage.
        if as_of >= "2026-12-08":
            edition = json.loads(Path(__file__).with_name("census_goods_202610.json").read_text(encoding="utf-8"))
            if edition.get("release") != "2026-12-08":
                raise ValueError("Check the dated Census goods edition")
            data["census_goods"] = edition
        data["annual_disclosures"] = [d for d in published_tables(as_of) if d["cik"] in cache]
        data["latest_fact_date"] = db.execute(
            "SELECT MAX(filed_date) FROM financial_facts WHERE filed_date<? AND cik IN "
            "(SELECT cik FROM listing_observations WHERE snapshot_id=?)",
            (as_of, snapshot["snapshot_id"])).fetchone()[0]
    template = (Path(__file__).parent / "dashboard.html").read_text(encoding="utf-8")
    # Full issuer reports contain thousands of rows. Avoid dozens of sequential
    # round trips on a cold edge while retaining the per-chunk identity checks.
    if issuer_mode and external_data:
        template = template.replace('<html lang="en">', '<html lang="en" data-theme="dark" data-preparing="true">', 1)
    data["nass_corn"] = _nass_corn_archive(as_of)
    data["bank_stress"] = _agency_editions("bank_stress.json", as_of, ("2025-09-30", "2026-06-24"))
    data["bank_credit"] = _agency_editions(
        "bank_credit.json", as_of, ("2026-05-27", "2026-11-02", "2026-11-24", "2026-12-01"))
    data["payments_releases"] = _agency_editions("payments_releases.json", as_of, (
        "2023-12-20", "2024-03-21", "2024-06-20", "2024-09-19", "2024-12-18",
        "2025-03-20", "2025-06-24", "2025-09-23", "2026-01-14", "2026-03-25",
        "2026-06-24", "2026-09-24", "2026-12-18",
    ))
    data["reported_dependencies"] = _filed_records("reported_dependencies.json", as_of)
    data["issuer_risk_receipts"] = _filed_records("issuer_risk_receipts.json", as_of)
    data["nass_planting"] = _nass_planting_archive(as_of)
    page_data = write_report_chunks(data, output, target_bytes=(4 if issuer_mode else 1) * 1024 * 1024) if external_data else data
    payload = json.dumps(page_data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    template = template.replace("/*DESIGN_CSS*/", (Path(__file__).parent / "design.css").read_text(encoding="utf-8"))
    template = template.replace("/*MODEL_SUITE_CODE*/", (Path(__file__).parent / "model_suite.js").read_text(encoding="utf-8"))
    template = template.replace("/*FUNNEL_CODE*/", (Path(__file__).parent / "funnel.js").read_text(encoding="utf-8"))
    template = template.replace("/*IDENTITY_REVIEW_CODE*/", (Path(__file__).parent / "identity_review.js").read_text(encoding="utf-8"))
    template = template.replace("/*RELATIONSHIP_REVIEW_CODE*/", (Path(__file__).parent / "relationship_review.js").read_text(encoding="utf-8"))
    template = template.replace("/*PRIVATE_SYNC_CODE*/", (Path(__file__).parent / "private_sync.js").read_text(encoding="utf-8"))
    template = template.replace("/*FMP_RESEARCH_CODE*/", (Path(__file__).parent / "fmp_research.js").read_text(encoding="utf-8"))
    template = template.replace("/*MARKET_VIEWS_CODE*/", (Path(__file__).parent / "market_views.js").read_text(encoding="utf-8"))
    template = template.replace("/*GLOBAL_ECONOMY_CODE*/", (Path(__file__).parent / "global_economy.js").read_text(encoding="utf-8"))
    template = template.replace("/*SCAN_CODE*/", (Path(__file__).parent / "scan.js").read_text(encoding="utf-8"))
    template = template.replace("/*DESK_CODE*/", (Path(__file__).parent / "desk.js").read_text(encoding="utf-8"))
    template = template.replace("/*TERMINAL_MATH_CODE*/", (Path(__file__).parent / "terminal_math.js").read_text(encoding="utf-8"))
    template = template.replace("/*TERMINAL_CODE*/", (Path(__file__).parent / "terminal.js").read_text(encoding="utf-8"))
    template = template.replace("/*TERMINAL_SHELL_CODE*/", (Path(__file__).parent / "terminal_shell.js").read_text(encoding="utf-8"))
    graphite = "\n".join((Path(__file__).parent / script).read_text(encoding="utf-8")
                         for script in ("graphite_plots.js", "graphite.js", "connected.js", "vault.js", "uk_screen.js", "uk_trade.js", "indicators.js", "economic_accounts.js", "release_analysis.js", "nass_yields.js"))
    atlas = (Path(__file__).parent / "atlas_data.json").read_text(encoding="utf-8")
    template = template.replace("/*GRAPHITE_CODE*/", graphite.replace("/*ATLAS_DATA*/null", atlas))
    template = template.replace("/*INTERFACE_CODE*/", (Path(__file__).parent / "interface.js").read_text(encoding="utf-8"))
    template = template.replace("/*WORKBENCH_CODE*/", (Path(__file__).parent / "workbench.js").read_text(encoding="utf-8"))
    template = template.replace("/*VALUATION_CODE*/", _valuation_script(data.get("issuer_capitalization", [])))
    template = template.replace("/*BRAIN_CODE*/", (Path(__file__).parent / "brain.js").read_text(encoding="utf-8"))
    template = template.replace("/*BRAIN_DECISION_CODE*/", (Path(__file__).parent / "brain_decision.js").read_text(encoding="utf-8"))
    template = template.replace("/*MARKET_QUESTIONS_CODE*/", (Path(__file__).parent / "market_questions.js").read_text(encoding="utf-8"))
    template = template.replace("/*INVESTMENTS_CODE*/", (Path(__file__).parent / "investments.js").read_text(encoding="utf-8"))
    output.write_text(template.replace("/*REPORT_DATA*/null", payload), encoding="utf-8")
    csv_path = output.with_suffix(".csv")
    with csv_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        strategy_columns = [column for name in ("quality", "growth", "value", *strategy_names)
                            for column in (f"{name}_score", f"{name}_reason")]
        writer.writerow(["ticker", "issuer_name", "exchange", "cik", "sic", "fiscal_period_end",
                         "revenue_usd", "free_cash_flow_usd", "market_cap_usd", "market_cap_date",
                         "daily_close_usd", "daily_close_date", "daily_close_source",
                         "market_cap_source", "market_cap_estimated", "shares_observed_date", "shares_filed_date",
                         "reported_shares", "share_filing_url",
                         *dict.fromkeys(strategy_columns)])
        for row in results:
            share = row.get("reported_shares") or row.get("market_cap_provenance") or {}
            safe_name = row["name"]
            if safe_name.lstrip().startswith(("=", "+", "-", "@")):
                safe_name = "'" + safe_name
            writer.writerow([row["ticker"], safe_name, row["exchange"], row["cik"], row["sic"],
                             row["period_end"], row["metrics"].get("revenue"),
                             row["metrics"].get("free_cash_flow"), row["market_cap_usd"],
                             row["market_cap_date"], (row.get("market_price") or {}).get("close"),
                             (row.get("market_price") or {}).get("as_of"),
                             (row.get("market_price") or {}).get("source"),
                             (row.get("market_cap_provenance") or {}).get("source"),
                             (row.get("market_cap_provenance") or {}).get("estimated"),
                             share.get("shares_date"), share.get("shares_filed"),
                             share.get("shares"), share.get("filing_url"), *[
                                 item for name in dict.fromkeys(("quality", "growth", "value", *strategy_names))
                                 for item in (row["screens"].get(name, {}).get("score"),
                                              row["screens"].get(name, {}).get("reason",
                                                                             unavailable_strategies.get(name, "not_run")))
                             ]])
    screened_counts = {name: sum(row["screens"].get(name, {}).get("score") is not None
                                 for row in results) for name in score_method}
    return {"html": str(output), "csv": str(csv_path), "as_of": as_of,
            "build_commit": build_commit,
            "score_method": data["score_method"], "run_ids": run_ids,
            "screened_counts": screened_counts, "news_status": news.get("status"),
            "candidates": len(results), "quality_screened": sum(r["screens"]["quality"]["score"] is not None for r in results),
            "growth_screened": sum(r["screens"]["growth"]["score"] is not None for r in results),
            "value_screened": sum(r["screens"]["value"]["score"] is not None for r in results)}

