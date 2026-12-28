"""Offline research only. No price discovery, broker, order or runtime wiring.

Reviewed UTC sessions, one primary listing per issuer, raw USD marks and
fractional shares. Full manifests are audit-only. See QUANT_SIMULATION_PILOT.
"""
from collections import defaultdict
from decimal import Context, Decimal, localcontext
from fractions import Fraction
import json

from .quant_annual_factors import _format
from .quant_portfolio_plan import replay_targets
from .quant_reliability import _day, _hash, _json, _label, _number, _positive_int, _time
from .quant_reviewed_universe import (
    REVISION_METHOD, _interval, _temporal, _unique_revisions, score_reviewed_universe,
)
from .quant_signal_schedule import validate_schedule
from .quant_strategy_comparison import _top
from .quant_studies import _wealth, risk

METHOD = "reviewed-session-simulation-v1"
MOMENTUM = "raw-total-momentum-v1"
ZERO = Decimal(0)


def _decimal(value):
    n = _number(value)
    return Decimal(n.numerator) / n.denominator


def _bps(value):
    rate = _decimal(value) / 10000
    if not 0 <= rate < 1:
        raise ValueError("basis points outside [0, 10000)")
    return rate


def _listed(listings, day, public, known):
    """Latest visible revision first. Never select today's surviving issuers."""
    by_listing = defaultdict(list)
    for row in listings:
        by_listing[_label(row["listing_id"])].append(row)
    roster = {}
    for name, revisions in by_listing.items():
        eligible = []
        for row in _unique_revisions(revisions):
            _label(row["evidence"])
            reason, released, _ = _temporal(row, public, known)
            if not reason:
                eligible.append((released, row))
        if not eligible:
            continue
        latest = max(stamp for stamp, _ in eligible)
        matches = [r for stamp, r in eligible if stamp == latest]
        if len(matches) != 1 or len({_label(r["issuer_id"]) for _, r in eligible}) > 1:
            raise ValueError("ambiguous listing or reused listing identity")
        row = matches[0]
        if row.get("status", "active") not in ("active", "revoked"):
            raise ValueError("unknown listing status")
        if _interval(row, day) and row.get("status") != "revoked":
            issuer = row["issuer_id"]
            if issuer in roster:
                raise ValueError("multiple primary listings for one issuer")
            roster[issuer] = name
    return roster


def _universe(listings, snapshot):
    roster = _listed(listings, _day(snapshot["as_of"]), _time(snapshot["as_of_public"]),
                     _time(snapshot["as_of_known"]))
    if set(roster) != set(snapshot["member_ids"]):
        raise ValueError("point-in-time listing roster differs from reviewed membership")
    return roster


def _bars(history, sessions):
    """No synthetic opens, forward filling, adjusted-price mixing or late vintages."""
    source = history["source"]
    _label(source["evidence"])
    if (source["rights"] not in ("synthetic", "reviewed_private_research")
            or source["currency"] != "USD" or source["basis"] != "raw"
            or source["complete_reviewed"] is not True):
        raise ValueError("require reviewed raw USD history and research rights")
    benchmark = _label(history["benchmark"])
    symbols = {_label(r["listing_id"]) for r in history["listings"]}
    if benchmark in symbols or set(history["bars"]) != set(sessions):
        raise ValueError("require distinct benchmark and exact session coverage")
    settled = set()
    result = {}
    for day, session in sessions.items():
        data = history["bars"][day]
        if benchmark not in data or set(data) - symbols - {benchmark}:
            raise ValueError("missing benchmark or unknown listing on " + day)
        opening_at = _time(session["open"])
        active = set(_listed(history["listings"], _day(day), opening_at, opening_at).values())
        result[day] = {}
        for name, bar in data.items():
            _label(bar["evidence"])
            if name in settled:
                raise ValueError("bar after terminal settlement")
            available = _time(bar["available_at"])
            if "settlement" in bar:
                amount = _decimal(bar["settlement"])
                if (set(bar) != {"settlement", "evidence", "available_at"} or amount < 0
                        or name == benchmark or available != _time(session["open"])):
                    raise ValueError("require unambiguous terminal cash at session open")
                settled.add(name)
                result[day][name] = {"settlement": amount}
                continue
            opening = None if bar["open"] is None else _decimal(bar["open"])
            close, split, dividend = map(_decimal, (bar["close"], bar["split"], bar["dividend"]))
            if (_time(bar["open_at"]) != opening_at or available != _time(session["close"])
                    or close <= 0 or split <= 0 or dividend < 0
                    or (opening is not None and opening <= 0) or (name == benchmark and opening is None)):
                raise ValueError("require contemporaneous raw bar and explicit actions on " + day)
            borrow = None if bar["borrow_bps"] is None else _bps(bar["borrow_bps"])
            result[day][name] = dict(open=opening, close=close, split=split, dividend=dividend,
                                     borrow=borrow, available=available, active=name in active)
    return result


def _momentum(snapshot, roster, spec, bars):
    """A fixed number of adjacent, completed sessions, including distributions."""
    if spec["method"] != MOMENTUM:
        raise ValueError("unsupported momentum formula")
    lookback = _positive_int(spec["lookback_sessions"])
    dates = [day for day in bars if day <= snapshot["as_of"]][-(lookback+1):]
    cutoff = min(_time(snapshot["as_of_public"]), _time(snapshot["as_of_known"]))
    for row in snapshot["issuers"]:
        if "momentum" in row["factors"]:
            raise ValueError("external momentum injection")
        name = roster[row["issuer_id"]]
        series = [bars[day].get(name) for day in dates]
        if len(series) <= lookback or any(not b or not b.get("active") or b["available"] > cutoff
                                          for b in series):
            continue
        wealth = Fraction(1)
        for prev, current in zip(series, series[1:]):
            wealth *= Fraction(current["split"] * current["close"] + current["dividend"]) / Fraction(prev["close"])
        stamp = series[-1]["available"].isoformat()
        row["factors"]["momentum"] = [dict(
            evidence=f"{name}/{dates[0]}/{dates[-1]}", revision=f"{name}/{dates[-1]}/{lookback}",
            method=MOMENTUM, public_at=stamp, known_at=stamp, reviewed_at=stamp, reviewed=True,
            period_end=dates[-1], value=_format(wealth - 1))]


def _signals(history, policy, bars):
    """Project only eligible evidence into signals. Never rank using a run hash."""
    if "plan" in policy:
        run = replay_targets(policy["plan"])
        manifest = run["manifest"]
        if history["snapshots"] or _json(manifest["calendar"]) != _json(history["calendar"]):
            raise ValueError("use the plan calendar and no substitute snapshots")
        for target, decision in zip(run["targets"], manifest["decisions"], strict=True):
            snapshot = decision["comparison_run"]["manifest"]["left"]["manifest"]["roster"]
            roster = _universe(history["listings"], snapshot)
            weights = {roster[i]: w for i, w in target["issuer_target_weights"].items()}
            yield dict(decision_id=target["decision_id"], decision_at=decision["decision_at"],
                       execution_at=target["execution_at"], roster=roster, weights=weights)
        return

    strategy = policy["strategy"]
    slots = _positive_int(policy["slots"])
    budget = _number(policy["budget"])
    if not 0 < budget <= 1:
        raise ValueError("gross budget must be positive and at most one")
    config = _hash({k: v for k, v in policy.items() if k != "approval"})
    receipt = policy["approval"]
    if history["source"]["rights"] != "synthetic" and "config_id" not in receipt:
        raise ValueError("reviewed policy requires an explicit configuration ID")
    if receipt["reviewed"] is not True or receipt.get("config_id", config) != config:
        raise ValueError("invalid policy review")
    signals, decisions = [], []
    for original in history["snapshots"]:
        snapshot = json.loads(_json(original))
        roster = _universe(history["listings"], snapshot)
        if "momentum" in strategy["factors"]:
            _momentum(snapshot, roster, strategy["factors"]["momentum"], bars)
        scored = score_reviewed_universe(snapshot, strategy, method=REVISION_METHOD)
        scores = scored["scoring"]["results"]
        chosen, boundary, _ = _top(scores, slots)
        slot = budget / slots if strategy["side"] == "long" else -budget / slots
        weights = {roster[i]: str(slot) for i in chosen}
        signal = {k: snapshot[k] for k in ("as_of", "as_of_public", "as_of_known",
                                            "decision_at", "execution_at")}
        signal["strategy_config_id"] = config
        view = dict(**signal, roster=roster, weights=weights, scores=scores, boundary_ties=boundary)
        signal["decision_id"] = _hash(view)
        signals.append(signal)
        decisions.append(dict(view, decision_id=signal["decision_id"]))
    validate_schedule(history["calendar"], dict(receipt, config_id=config), signals)
    yield from decisions


def _passive(index, previous, overnight, intraday):
    """Scale each leg using exposure fixed *before* that leg, never a run average."""
    gap = ((index["open"] * index["split"] + index["dividend"]) / previous - 1
           if previous is not None else ZERO)
    move = index["close"] / index["open"] - 1
    # The unscaled index reinvests its distributions at the close. The
    # matched index re-targets exposure at the open, after the overnight gap.
    passive = ((index["close"] * index["split"] + index["dividend"]) / previous - 1
               if previous is not None else move)
    if 1 + overnight * gap <= 0 or 1 + intraday * move < 0:
        raise ValueError("insolvent exposure-matched benchmark")
    return passive, (1 + overnight * gap) * (1 + intraday * move) - 1


def _execute(bars, benchmark, decisions, policy):
    """Fractional opening rebalances. Held assets are marked through every session."""
    equity = cash = _decimal(policy["initial_cash"])
    fee_rate, slip_rate = _bps(policy["fee_bps"]), _bps(policy["slippage_bps"])
    if equity <= 0 or fee_rate + slip_rate >= 1:
        raise ValueError("invalid cash or trading friction")
    schedule = {_time(row["execution_at"]).date().isoformat(): row["weights"] for row in decisions}
    if not schedule or not set(schedule) <= set(bars):
        raise ValueError("uncovered execution")
    start = min(schedule)
    positions = {}
    previous_index = None
    rows = []
    for day, marks in bars.items():
        if day < start:
            continue
        overnight = (equity - cash) / equity
        targets = schedule.get(day)
        failed, fills, settlements = {}, [], {}
        names = sorted(set(positions) | set(targets or {}))
        for name in names:
            if name not in marks:
                raise ValueError(f"missing execution or valuation evidence for {name} on {day}")
            bar = marks[name]
            if "settlement" in bar:
                if name in positions:
                    proceeds = positions.pop(name) * bar["settlement"]
                    settlements[name] = float(proceeds)
                    cash += proceeds
                if targets and name in targets:
                    failed[name] = "delisted"
            elif not bar["active"]:
                if name in positions:
                    raise ValueError("inactive holding requires explicit settlement")
                failed[name] = "inactive_listing"
            elif name in positions:
                if bar["open"] is None:
                    raise ValueError("held listing lacks an opening valuation")
                cash += positions[name] * bar["dividend"]
                positions[name] *= bar["split"]
            elif bar["open"] is None:
                failed[name] = "no_open"
        opening = cash + sum(q * marks[n]["open"] for n, q in positions.items())
        if opening < 0 or (not opening and positions):
            raise ValueError("insolvent at open")
        fees = slippage = traded = borrow = ZERO
        for name in names:
            if name in failed or name in settlements:
                continue
            bar = marks[name]
            price = bar["open"]
            held = positions.get(name, ZERO)
            desired = held
            if targets is not None:
                weight = Fraction(targets.get(name, "0"))
                desired = opening * weight.numerator / weight.denominator / price
            if desired < 0 and bar["borrow"] is None:
                failed[name] = "borrow_recall" if held < 0 else "no_borrow"
                desired = ZERO
            change = desired - held
            if change:
                value = abs(change) * price
                fill = price * (1 + slip_rate if change > 0 else 1 - slip_rate)
                traded += value
                fees += value * fee_rate
                slippage += value * slip_rate
                cash -= change * fill + value * fee_rate
                fills.append(dict(listing_id=name, shares=float(change), fill_price=float(fill)))
            if desired:
                positions[name] = desired
                if desired < 0:
                    borrow += -desired * price * bar["borrow"]
            else:
                positions.pop(name, None)
        cash -= borrow
        if cash < -opening * Decimal("1e-30"):
            raise ValueError("cash insufficient for costs, reduce target budget")
        notionals = [q * marks[n]["open"] for n, q in positions.items()]
        net = sum(notionals, ZERO) / opening if opening else ZERO
        gross = sum(map(abs, notionals), ZERO) / opening if opening else ZERO
        index = marks[benchmark]
        passive, matched = _passive(index, previous_index, overnight, net)
        previous_index = index["close"]
        close = cash + sum(q * marks[n]["close"] for n, q in positions.items())
        if close < 0:
            raise ValueError("loss exceeds capital")
        rows.append(dict(date=day, net_return=float(close / equity - 1), equity=float(close),
                         cash=float(cash), fees=float(fees), slippage=float(slippage),
                         borrow=float(borrow), turnover=float(traded / opening if opening else 0),
                         gross_exposure=float(gross), net_exposure=float(net),
                         passive_return=float(passive), benchmark_return=float(matched),
                         fills=fills, failed=failed, settlements=settlements))
        equity = close
        if not equity:
            break
    return rows


def simulate(history, policy):
    """Return a deterministic, replayable audit report. No broker-side effects."""
    history, policy = json.loads(_json([history, policy]))
    manifest = dict(method=METHOD, history=history, policy=policy)
    sessions = {r["date"]: r for r in sorted(history["calendar"]["days"], key=lambda r: r["date"])
                if r["status"] == "open"}
    with localcontext(Context(prec=36)):
        bars = _bars(history, sessions)
        decisions = list(_signals(history, policy, bars))
        rows = _execute(bars, history["benchmark"], decisions, policy)
    report = dict(manifest=manifest, run_id=_hash(manifest), decisions=decisions,
                  sessions=rows, risk=_summary(rows))
    _json(report)  # reject non-finite exports, including cash and fills
    return report


def _summary(rows):
    result = risk(rows)
    result["passive_total_return"] = _wealth(r["passive_return"] for r in rows)[-1] - 1
    return result


def replay_simulation(report):
    manifest = report["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != report["run_id"]:
        raise ValueError("simulation manifest integrity failure")
    rebuilt = simulate(manifest["history"], manifest["policy"])
    if _json(rebuilt) != _json(report):
        raise ValueError("simulation replay mismatch")
    return rebuilt
