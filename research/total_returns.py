"""Reviewed ledger-native gross total return, reinvesting at ex-date closes.

A retrospective index convention, not an executable strategy or cash settlement.
All required closes are explicitly pinned to immutable eligible observation IDs.
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import date, datetime
from fractions import Fraction
import hashlib
import json
import re
import sqlite3

from . import price_reconstruction as reconstruction
from . import price_vintages as vintages

METHOD = "listing-gross-ex-date-close-reinvestment-v1"


@contextmanager
def _atomic(db, name):
    db.execute("SAVEPOINT " + name)
    try:
        yield
    except BaseException:
        db.execute("ROLLBACK TO " + name)
        db.execute("RELEASE " + name)
        raise
    else:
        db.execute("RELEASE " + name)


def migrate(db: sqlite3.Connection) -> int:
    """Add a child run table; migrate both parent pilots first."""
    with _atomic(db, "total_return_migrate"):
        db.execute("SELECT run_id FROM price_reconstruction_runs LIMIT 0")
        db.execute("SELECT observation_id FROM raw_close_observations LIMIT 0")
        db.execute("""CREATE TABLE IF NOT EXISTS total_return_runs (
            run_id TEXT PRIMARY KEY,
            reconstruction_run_id TEXT NOT NULL REFERENCES price_reconstruction_runs(run_id),
            security_id INTEGER NOT NULL REFERENCES securities(security_id),
            method TEXT NOT NULL, payload_json TEXT NOT NULL)""")
        return db.execute("SELECT COUNT(*) FROM total_return_runs").fetchone()[0]


def rollback(db: sqlite3.Connection) -> None:
    with _atomic(db, "total_return_rollback"):
        db.execute("DROP TABLE IF EXISTS total_return_runs")


def _day(value):
    try:
        if date.fromisoformat(value).isoformat() != value:
            raise ValueError()
        return value
    except (TypeError, ValueError) as exc:
        raise ValueError("price_date_invalid") from exc


def _time(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.utcoffset() is None:
        raise ValueError("timezone_required")
    return parsed


def _ratio(value):
    return {"numerator": str(value.numerator), "denominator": str(value.denominator)}


def _hash(payload):
    data = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(data.encode()).hexdigest(), data


def _calculate(db: sqlite3.Connection, *, security_id: int,
                             price_source: str, series_key: str, currency: str,
                             start_date: str, end_date: str, price_pins: dict[str, str],
                             action_observation_ids: list[str], coverage: dict,
                             as_of_public: str, as_of_known: str) -> tuple[dict, dict]:
    """Pure database read and exact arithmetic shared by creation and replay."""

    start_date, end_date = _day(start_date), _day(end_date)
    if start_date >= end_date:
        raise ValueError("interval_invalid")
    if not isinstance(price_pins, dict) or any(
            not isinstance(key, str) or not isinstance(value, str) or not value
            for key, value in price_pins.items()):
        raise ValueError("price_pins_invalid")
    if not isinstance(action_observation_ids, list) or any(
            not isinstance(value, str) or not value for value in action_observation_ids):
        raise ValueError("action_pins_invalid")
    if len(set(action_observation_ids)) != len(action_observation_ids):
        raise ValueError("duplicate_action_pin")
    if start_date not in price_pins or end_date not in price_pins:
        raise ValueError("endpoint_price_pin_required")
    cutoffs = dict(as_of_public=as_of_public, as_of_known=as_of_known)
    rows = {}

    def resolve(day):
        if day not in price_pins:
            raise ValueError("ex_date_price_pin_required")
        result = vintages.resolve_close(db, security_id=security_id, source=price_source,
            series_key=series_key, currency=currency, price_date=day,
            observation_id=price_pins[day], **cutoffs)
        if result["status"] != "resolved":
            raise ValueError("pinned_close_unavailable")
        row = result["observation"]
        # Apply the raw-close writer's provenance syntax to retained imports too.
        # A self-consistent row hash alone cannot make malformed metadata valid.
        try:
            vintages._text(row["revision_key"], "revision_key")
            vintages._number(row["raw_close"])
            source_digest = row["source_payload_sha256"]
            if source_digest is not None and (not isinstance(source_digest, str)
                    or not re.fullmatch(r"[0-9a-f]{64}", source_digest)):
                raise ValueError("source_payload_sha256_invalid")
        except (ValueError, KeyError, TypeError) as exc:
            raise ValueError("pinned_close_metadata_integrity_failure") from exc
        original = {key: value for key, value in row.items() if key != "observation_id"}
        if _hash(original)[0] != row["observation_id"]:
            raise ValueError("total_return_price_observation_integrity_failure")
        # Recheck raw instants and value, not only the indexed UTC eligibility keys.
        # An inconsistent imported row must not authorize a late dividend close.
        for raw, indexed in (("public_available_at", "public_utc"),
                             ("first_known_at", "known_utc"), ("observed_at", "observed_utc")):
            if vintages._utc(vintages._time(row[raw], raw)) != row[indexed]:
                raise ValueError("pinned_close_temporal_integrity_failure")
        reconstruction._price(vintages.reconstruction_price(row), security_id,
            reconstruction._time(as_of_public, "as_of_public"),
            reconstruction._time(as_of_known, "as_of_known"))
        rows[day] = row
        return rows[day]

    start, end = resolve(start_date), resolve(end_date)
    parent = reconstruction._calculate(db, security_id=security_id,
        start_price=vintages.reconstruction_price(start),
        end_price=vintages.reconstruction_price(end), coverage=coverage, **cutoffs)
    events = parent["actions"]
    if {row["observation_id"] for row in events} != set(action_observation_ids):
        raise ValueError("reviewed_action_set_mismatch")
    # A reviewed coverage claim may not predate the observations it attests.
    reviewed = _time(coverage["reviewed_at"])
    if any(_time(row["reviewed_at"]) > reviewed for row in events):
        raise ValueError("coverage_review_precedes_action_review")
    dividend_dates = {row["ex_date"] for row in events if row["action_type"] == "cash_dividend"}
    needed = {start_date, end_date} | dividend_dates
    if needed - price_pins.keys():
        raise ValueError("ex_date_price_pin_required")
    if price_pins.keys() - needed:
        raise ValueError("unexpected_price_pin")
    for day in sorted(dividend_dates):
        if day not in rows:
            resolve(day)
    ordered = [rows[day] for day in sorted(rows)]
    if any(_time(a["close_at"]) >= _time(b["close_at"]) for a,b in zip(ordered,ordered[1:])):
        raise ValueError("close_order_invalid")

    shares = Fraction(1)
    steps = []
    for row in events:
        before = shares
        step = {"action_observation_id": row["observation_id"],
                "action_type": row["action_type"], "shares_before": _ratio(before)}
        if row["action_type"] == "split":
            split = Fraction(row["ratio_numerator"]) / Fraction(row["ratio_denominator"])
            shares *= split
            step.update(date=row["effective_date"], split_ratio=_ratio(split))
        else:
            day = row["ex_date"]
            close = rows[day]
            entitlement = shares * Fraction(row["cash_amount"])
            purchased = entitlement / Fraction(close["raw_close"])
            shares += purchased
            step.update(date=day, reinvestment_price_observation_id=close["observation_id"],
                        gross_entitlement=_ratio(entitlement), shares_added=_ratio(purchased))
        step["shares_after"] = _ratio(shares)
        steps.append(step)
    initial = Fraction(start["raw_close"])
    ending = shares * Fraction(end["raw_close"])
    payload = dict(method=METHOD, security_id=security_id, currency=currency,
        price_source=price_source, series_key=series_key,
        as_of_public=parent["as_of_public"], as_of_known=parent["as_of_known"],
        reconstruction_run_id=parent["run_id"], coverage=coverage,
        price_observations=ordered, action_observations=events, steps=steps,
        ending_shares_per_initial_share=_ratio(shares), ending_value_per_initial_share=_ratio(ending),
        split_adjusted_price_return=parent["split_adjusted_price_return"],
        cash_inclusive_holding_period_return=parent["cash_inclusive_holding_period_return"],
        gross_reinvested_total_return=_ratio(ending / initial - 1),
        reinvestment_convention="ex_date_unadjusted_close", dividend_reinvestment=True,
        executable_cash_flow=False)
    return payload, parent


def reconstruct_total_return(db: sqlite3.Connection, *, security_id: int,
                             price_source: str, series_key: str, currency: str,
                             start_date: str, end_date: str, price_pins: dict[str, str],
                             action_observation_ids: list[str], coverage: dict,
                             as_of_public: str, as_of_known: str) -> dict:
    """Reinvest gross cash entitlements; persist parent and child atomically."""
    with _atomic(db, "total_return_reconstruct"):
        payload, parent = _calculate(db, security_id=security_id,
            price_source=price_source, series_key=series_key, currency=currency,
            start_date=start_date, end_date=end_date, price_pins=price_pins,
            action_observation_ids=action_observation_ids, coverage=coverage,
            as_of_public=as_of_public, as_of_known=as_of_known)
        reconstruction._persist(db, parent)
        run_id, serialized = _hash(payload)
        db.execute("INSERT INTO total_return_runs VALUES (?,?,?,?,?) ON CONFLICT(run_id) DO NOTHING",
                   (run_id,parent["run_id"],security_id,METHOD,serialized))
        saved = db.execute("SELECT payload_json FROM total_return_runs WHERE run_id=?", (run_id,)).fetchone()
        if saved is None or saved[0] != serialized:
            raise ValueError("total_return_run_conflict")
        get_run(db, run_id)
        return {"run_id":run_id, **payload}


def get_run(db: sqlite3.Connection, run_id: str) -> dict | None:
    """Revalidate retained evidence in one read snapshot; never write a run."""
    with _atomic(db, "total_return_read"):
        return _read_run(db, run_id)


def _read_run(db, run_id):
    row = db.execute("""SELECT reconstruction_run_id, security_id, method, payload_json
        FROM total_return_runs WHERE run_id=?""", (run_id,)).fetchone()
    if row is None:
        return None
    parent_id, security_id, method, serialized = row
    if not isinstance(serialized, str) or hashlib.sha256(serialized.encode()).hexdigest() != run_id:
        raise ValueError("total_return_run_integrity_failure")
    try:
        payload = json.loads(serialized)
    except (ValueError, TypeError) as exc:
        raise ValueError("total_return_run_integrity_failure") from exc
    if (not isinstance(payload, dict) or "run_id" in payload
            or type(payload.get("security_id")) is not int
            or payload["security_id"] != security_id
            or not isinstance(parent_id, str)
            or payload.get("reconstruction_run_id") != parent_id
            or payload.get("method") != METHOD or method != METHOD):
        raise ValueError("total_return_envelope_integrity_failure")
    parent = reconstruction.get_run(db, parent_id)
    if parent is None:
        raise ValueError("total_return_parent_missing")
    shared = ("security_id", "as_of_public", "as_of_known", "coverage",
              "split_adjusted_price_return", "cash_inclusive_holding_period_return")
    if (any(key not in payload or key not in parent or payload[key] != parent[key] for key in shared)
            or "actions" not in parent or "action_observations" not in payload
            or payload["action_observations"] != parent["actions"]):
        raise ValueError("total_return_parent_lineage_mismatch")
    try:
        prices = payload["price_observations"]
        if not isinstance(prices, list) or len(prices) < 2:
            raise ValueError("total_return_parent_lineage_mismatch")
        scope = {"security_id": security_id, "source": payload["price_source"],
                 "series_key": payload["series_key"], "currency": payload["currency"]}
        if (any(not isinstance(scope[key], str) or not scope[key]
                for key in ("source", "series_key", "currency"))
                or any(not isinstance(price, dict)
                       or type(price.get("security_id")) is not int
                       or any(key not in price or price[key] != value
                              for key, value in scope.items())
                       for price in prices)):
            raise ValueError("total_return_price_scope_mismatch")
        if (vintages.reconstruction_price(prices[0]) != parent["start_price"]
                or vintages.reconstruction_price(prices[-1]) != parent["end_price"]):
            raise ValueError("total_return_parent_lineage_mismatch")
        # The embedded price observation IDs bind the full immutable row,
        # including series and revision metadata omitted by the parent adapter.
        for price in prices:
            observation_id = price.get("observation_id")
            original = {key: value for key, value in price.items() if key != "observation_id"}
            expected_id, _ = _hash(original)
            if observation_id != expected_id:
                raise ValueError("total_return_price_observation_integrity_failure")
    except (KeyError, TypeError, IndexError) as exc:
        raise ValueError("total_return_parent_lineage_mismatch") from exc
    try:
        # Preserve original pins: never replace them with a newer eligible revision.
        pins = {price["price_date"]: price["observation_id"] for price in prices}
        if len(pins) != len(prices):
            raise ValueError("duplicate_price_date")
        expected, expected_parent = _calculate(db, security_id=security_id,
            price_source=payload["price_source"], series_key=payload["series_key"],
            currency=payload["currency"], start_date=parent["start_price"]["price_date"],
            end_date=parent["end_price"]["price_date"], price_pins=pins,
            action_observation_ids=[action["observation_id"] for action in payload["action_observations"]],
            coverage=payload["coverage"], as_of_public=payload["as_of_public"],
            as_of_known=payload["as_of_known"])
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError) as exc:
        raise ValueError("total_return_replay_integrity_failure") from exc
    # Full canonical payload equality covers price rows, action rows, exact dates,
    # ordered steps, rational outputs, conventions and non-executable flags.
    expected_id, expected_json = _hash(expected)
    if (expected_id != run_id or expected_json != serialized
            or expected_parent["run_id"] != parent_id):
        raise ValueError("total_return_replay_integrity_failure")
    return {"run_id":run_id, **payload}
