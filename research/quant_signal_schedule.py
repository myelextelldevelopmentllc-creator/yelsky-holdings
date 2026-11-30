"""Offline, caller-attested session and signal timing validation.

No exchange calendar discovery, market prices, trading, or return computation.
UTC single-day sessions only; overnight sessions require a different contract.
"""
from datetime import timedelta, timezone
import json

from .quant_reliability import _day, _hash, _json, _label, _time

METHOD = "reviewed-next-session-schedule-v1"


def _utc_day(stamp):
    return stamp.astimezone(timezone.utc).date()


def _digest(value):
    if not isinstance(value, str) or len(value) != 64 or any(
            char not in "0123456789abcdef" for char in value):
        raise ValueError("expected lowercase SHA-256 identity")
    return value


def validate_schedule(calendar, strategy, signals):
    """Pin a fixed strategy and non-overlapping next-session execution plan.

    The calendar must explicitly cover every UTC date in a bounded interval.
    Its completeness and review, and strategy provenance, are assertions,
    not verified exchange records or authenticated signatures.
    """
    calendar, strategy, signals = json.loads(_json([calendar, strategy, signals]))
    _label(calendar["calendar_id"])
    _label(calendar["evidence"])
    if calendar["complete_reviewed"] is not True:
        raise ValueError("complete reviewed calendar required")
    cal_public = _time(calendar["public_at"])
    cal_known = _time(calendar["known_at"])
    cal_review = _time(calendar["reviewed_at"])
    if not cal_public <= cal_known <= cal_review:
        raise ValueError("invalid calendar chronology")
    _digest(strategy["config_id"])
    _label(strategy["evidence"])
    strategy_known = _time(strategy["known_at"])
    strategy_review = _time(strategy["reviewed_at"])
    if strategy_known > strategy_review:
        raise ValueError("strategy review predates local knowledge")
    start, end = _day(calendar["start"]), _day(calendar["end"])
    if not 0 <= (end - start).days <= 3660:
        raise ValueError("invalid bounded calendar interval")
    rows = calendar["days"]
    if not isinstance(rows, list):
        raise ValueError("calendar days must be a list")
    days = {}
    for row in rows:
        day = _day(row["date"])
        _label(row["evidence"])
        if day in days or not start <= day <= end:
            raise ValueError("duplicate or out-of-range calendar date")
        if row["status"] == "closed":
            if row["open"] is not None or row["close"] is not None:
                raise ValueError("closed day has session times")
            days[day] = None
        elif row["status"] == "open":
            opening, closing = _time(row["open"]), _time(row["close"])
            if not opening < closing or _utc_day(opening) != day or _utc_day(closing) != day:
                raise ValueError("invalid UTC single-day session")
            days[day] = (opening, closing, row)
        else:
            raise ValueError("unknown calendar status")
    if len(days) != (end - start).days + 1:
        raise ValueError("calendar has missing dates")
    if not isinstance(signals, list) or not signals:
        raise ValueError("explicit nonempty signal schedule required")
    output = []
    previous_execution = None
    seen = set()
    for signal in signals:
        decision_id = _digest(signal["decision_id"])
        if decision_id in seen:
            raise ValueError("duplicate signal identity")
        seen.add(decision_id)
        decision = _time(signal["decision_at"])
        public = _time(signal["as_of_public"])
        known = _time(signal["as_of_known"])
        if _day(signal["as_of"]) != _utc_day(decision):
            raise ValueError("signal day must match UTC decision instant")
        if not (public <= decision and known <= decision
                and cal_public <= public and cal_review <= known
                and strategy_review <= known):
            raise ValueError("calendar, strategy or information not available at decision")
        if signal["strategy_config_id"] != strategy["config_id"]:
            raise ValueError("strategy configuration changed")
        if previous_execution is not None and decision <= previous_execution:
            raise ValueError("signal overlaps prior planned execution")
        day = _utc_day(decision)
        if not start <= day <= end:
            raise ValueError("signal outside calendar coverage")
        session = days[day]
        if session is not None and decision < session[1]:
            raise ValueError("only after-close or closed-day signals supported")
        next_day = day + timedelta(days=1)
        while next_day <= end and days[next_day] is None:
            next_day += timedelta(days=1)
        if next_day > end:
            raise ValueError("no covered next open session")
        opening, closing, session_row = days[next_day]
        if _time(signal["execution_at"]) != opening or opening <= decision:
            raise ValueError("execution must be exact next covered session open")
        output.append({"decision_id": decision_id, "decision_at": signal["decision_at"],
                       "execution_at": session_row["open"], "session_date": session_row["date"],
                       "session_evidence": session_row["evidence"]})
        previous_execution = opening
    calendar["days"].sort(key=lambda row: row["date"])
    manifest = {"method": METHOD, "calendar": calendar, "strategy": strategy, "signals": signals}
    return {"run_id": _hash(manifest), "manifest": manifest, "schedule": output}


def replay_schedule(run):
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("schedule manifest integrity failure")
    rebuilt = validate_schedule(manifest["calendar"], manifest["strategy"], manifest["signals"])
    if rebuilt != run:
        raise ValueError("schedule replay mismatch")
    return rebuilt
