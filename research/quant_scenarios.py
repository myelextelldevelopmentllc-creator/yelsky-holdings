"""Run a fixed, deliberately adverse synthetic study. No fetching or orders."""
import argparse
from datetime import date, timedelta
from decimal import Context, Decimal, localcontext
import json
from pathlib import Path

from .quant_reliability import _hash, _json, _time
from .quant_simulation import MOMENTUM, _bars, _execute, _summary, simulate
from .quant_studies import risk, walk_forward

METHOD = "reviewed-walk-forward-v1"


def run_study(history, policies, *, train, test, embargo, holdout):
    """Rebalance the selected policies in one account, including switch costs.

    Policies are fixed before the first decision. Every candidate must use
    the same inputs, opening capital, costs and daily decision schedule.
    """
    parameters = dict(train=train, test=test, embargo=embargo, holdout=holdout)
    history, policies = json.loads(_json([history, policies]))
    shared = {tuple(p[k] for k in ("initial_cash", "fee_bps", "slippage_bps"))
              for p in policies.values()}
    if len(shared) != 1 or any("plan" in p for p in policies.values()):
        raise ValueError("need comparable daily scoring policies under identical costs")
    trials, schedule = {}, {}
    for name, policy in policies.items():
        run = simulate(history, policy)
        trials[name] = {k: run[k] for k in ("run_id", "risk", "sessions")}
        schedule[name] = {_time(d["execution_at"]).date().isoformat(): d for d in run["decisions"]}
        if list(schedule[name]) != [s["date"] for s in run["sessions"]]:
            raise ValueError("every session requires an explicit decision and valuation")

    selection = walk_forward({k: v["sessions"] for k, v in trials.items()}, **parameters)
    calendar = {s["date"]: s for s in sorted(history["calendar"]["days"], key=lambda s: s["date"])
                if s["status"] == "open"}
    decisions = []
    for fold in selection["folds"]:
        name = fold["selected"]
        for day, decision in schedule[name].items():
            if fold["test_start"] <= day <= fold["test_end"]:
                if _time(calendar[fold["train_end"]]["close"]) >= _time(decision["decision_at"]):
                    raise ValueError("training overlaps decision")
                decisions.append(dict(decision, candidate=name))
    with localcontext(Context(prec=36)):
        rows = _execute(_bars(history, calendar), history["benchmark"], decisions,
                        next(iter(policies.values())))
    if len(rows) != len(decisions):
        raise ValueError("insolvent study cannot support all test windows")
    for row, decision in zip(rows, decisions):
        row["candidate"] = decision["candidate"]
    manifest = dict(method=METHOD, history=history, policies=policies, parameters=parameters)
    report = dict(run_id=_hash(manifest), manifest=manifest, trials=trials, selection=selection,
                  decisions=decisions, sessions=rows, risk=_summary(rows),
                  holdout_risk=_summary(rows[-holdout:]))
    _json(report)
    return report


def replay_study(report):
    m = report["manifest"]
    if m["method"] != METHOD or report["run_id"] != _hash(m):
        raise ValueError("study manifest integrity failure")
    rebuilt = run_study(m["history"], m["policies"], **m["parameters"])
    if _json(rebuilt) != _json(report):
        raise ValueError("study replay mismatch")
    return rebuilt


def portfolio_csv(rows):
    """Worker 04 / #316 private import, percentage points, zero external flows."""
    if not 30 <= len(rows) <= 10000:
        raise ValueError("Portfolio Risk requires 30 to 10000 sessions")
    risk(rows)  # validate chronology, pairs and finite inputs before projection

    def percent(value):
        result = format(Decimal(str(value)) * 100, "f")
        if not -100 < float(result) <= 10000:
            raise ValueError("return outside Portfolio Risk range")
        return result

    lines = ["date,return_pct,benchmark_pct"]
    for row in rows:
        lines.append(",".join((row["date"], percent(row["net_return"]),
                               percent(row["benchmark_return"]))))
    return "\n".join(lines) + "\n"


def _calendar():
    start = date(2020, 1, 6)
    days, sessions = [], []
    while len(sessions) < 102:
        day = start + timedelta(days=len(days))
        key = day.isoformat()
        trading = day.weekday() < 5
        if trading:
            sessions.append(key)
        days.append(dict(date=key, status="open" if trading else "closed",
                         open=key+"T13:30:00Z" if trading else None,
                         close=key+"T20:00:00Z" if trading else None, evidence="fictional UTC calendar"))
    return days, sessions


def _prices(sessions, change):
    # Fixed opposing trends, a crash with an opening gap and terminal loss,
    # then a reversal. Integer cents avoid machine-specific random sequences.
    prices = {"L"+str(i): 10000 for i in range(7)} | {"index": 10000}
    bars = {}
    for i, key in enumerate(sessions):
        bars[key] = day = {}
        for name, prior in prices.items():
            if name == "L5" and i >= change:
                if i == change:
                    day[name] = dict(settlement=0, available_at=key+"T13:30:00Z",
                                     evidence="synthetic bankruptcy")
                continue
            if name == "L6" and i < change:
                continue
            tilt = 0 if name == "index" else int(name[1:]) * 2 - 5
            drift = 25 + 15 * tilt if i < change else 5 - 14 * tilt
            if change <= i < change + 14:
                drift -= 180
            opening = prior * 70 // 100 if i == change else prior
            prices[name] = max(1, opening * (10000 + drift) // 10000)
            day[name] = dict(open=str(Decimal(opening) / 100), close=str(Decimal(prices[name]) / 100),
                             split=1, dividend=0, borrow_bps=None, open_at=key+"T13:30:00Z",
                             available_at=key+"T20:00:00Z", evidence="synthetic raw USD " + key)
    return bars


def scenario():
    """Public test vector. Old and new issuers coexist in the audit history."""
    days, sessions = _calendar()
    change = 40
    early = "2020-01-01T00:00:00Z"

    def reviewed(stamp=early):
        return dict(public_at=stamp, known_at=stamp, reviewed_at=stamp, reviewed=True,
                    evidence="synthetic:" + stamp)

    calendar = dict(calendar_id="fictional-weekdays", start=sessions[0], end=sessions[-1],
                    complete_reviewed=True, days=days, **reviewed())
    listings, issuers = [], {}
    for n in range(7):
        issuer = str(n)
        listed = sessions[change] if n == 6 else sessions[0]
        stamp = listed+"T12:00:00Z" if n == 6 else early
        membership = dict(**reviewed(stamp), valid_from=listed, valid_to=None, revision="initial")
        listings.append(dict(membership, issuer_id=issuer, listing_id="L"+issuer))
        if n == 5:
            listings.append(dict(**reviewed(sessions[change]+"T12:00:00Z"), valid_from=listed,
                                 valid_to=sessions[change], revision="exit", issuer_id="5", listing_id="L5"))
        group = dict(membership, classification_id="first", category="operating",
                     scheme="fixture", sector="industrial", country="US")
        factor = dict(**reviewed(stamp), revision="original", period_end="2019-12-31",
                      value=n, method="fixture-quality-v1")
        issuers[issuer] = dict(issuer_id=issuer, membership=membership,
                               classifications=[group], factors={"quality": [factor]})
    snapshots = []
    for i in range(5, len(sessions)-1):
        day = sessions[i]
        close = day + "T20:00:00Z"
        members = list("012345" if i < change else "012346")
        snapshots.append(dict(**reviewed(close), as_of=day, as_of_known=close, as_of_public=close,
                              decision_at=close, execution_at=sessions[i+1]+"T13:30:00Z",
                              complete_reviewed=True, classification_scheme="fixture",
                              universe_version="primary-usd-v1", member_ids=members,
                              issuers=[issuers[key] for key in members]))
    source = dict(rights="synthetic", evidence="adverse-regimes-v1", currency="USD",
                  basis="raw", complete_reviewed=True)
    history = dict(calendar=calendar, listings=listings, benchmark="index", snapshots=snapshots,
                   source=source, bars=_prices(sessions, change))

    quality = dict(method="fixture-quality-v1", weight=1, direction="higher", max_age_days=365)
    momentum = dict(method=MOMENTUM, weight=1, direction="higher", max_age_days=1,
                    lookback_sessions=5)
    candidates = {
        "quality": {"quality": quality},
        "reverse": {"quality": dict(quality, direction="lower")},
        "momentum": {"momentum": momentum},
        "blend": {"quality": dict(quality, weight="0.5"), "momentum": dict(momentum, weight="0.5")},
    }
    policies = {}
    for name, factors in candidates.items():
        strategy = dict(version=name+"-v1", side="long", min_peers=5, scopes=["sector_country"],
                        min_coverage=1, winsorize_1_99=False, factors=factors)
        policy = dict(strategy=strategy, budget="0.8", slots=2, initial_cash=10000,
                      fee_bps=10, slippage_bps=5)
        policies[name] = dict(policy, approval=dict(**reviewed(), config_id=_hash(policy)))
    return dict(history=history, policies=policies, train=32, test=12, embargo=1, holdout=30)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", choices=("summary", "audit", "portfolio"), default="summary")
    parser.add_argument("--replay", type=Path, help="verify a saved study audit JSON before exporting")
    args = parser.parse_args()
    if args.replay:
        run = replay_study(json.loads(args.replay.read_text(encoding="utf-8")))
    else:
        run = run_study(**scenario())
    if args.output == "portfolio":
        print(portfolio_csv(run["sessions"]), end="")
    elif args.output == "audit":
        print(_json(run))
    else:
        summary = {k: run[k] for k in ("run_id", "selection", "risk", "holdout_risk")}
        summary["trials"] = {k: v["risk"] for k, v in run["trials"].items()}
        summary["source"] = run["manifest"]["history"]["source"]
        print(json.dumps(summary, indent=2, sort_keys=True, allow_nan=False))


if __name__ == "__main__":
    main()
