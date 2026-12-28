"""Paired session risk and expanding-window diagnostics for offline simulations."""
from math import fsum, isfinite, sqrt
from statistics import covariance, mean, stdev
from sys import float_info

from .quant_reliability import _day, _label


def _sessions(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("nonempty session history required")
    days = []
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            raise ValueError("session record required")
        day = _day(row.get("date"))
        if days and day <= days[-1]:
            raise ValueError("session dates must be strictly increasing")
        days.append(day)
        for key in ("net_return", "benchmark_return", "gross_exposure", "net_exposure"):
            value = row.get(key)
            if type(value) not in (int, float) or not -float_info.max <= value <= float_info.max:
                raise ValueError("finite numeric " + key + " required")
        if abs(row["net_exposure"]) > row["gross_exposure"]:
            raise ValueError("absolute net exposure exceeds gross")
        worst = min(row["net_return"], row["benchmark_return"])
        if worst < -1 or (worst == -1 and i != len(rows) - 1):
            raise ValueError("total loss can only end a path")
    return days


def _wealth(returns):
    path = []
    value = 1.0
    for r in returns:
        value *= 1 + r
        if not isfinite(value) or (value == 0 and r != -1):
            raise ValueError("compounded wealth outside numeric range")
        path.append(value)
    return path


def _tail(losses, level):
    # Descending losses, nearest rank VaR and a fractional boundary for ES.
    mass = len(losses) * (100 - level) / 100
    whole = int(mass)
    value = losses[whole]
    es = (fsum(losses[:whole]) + value * (mass - whole)) / mass
    return dict(level=level, mass=mass, value=value, es=es)


def risk(rows):
    """Decimal simple returns, unit opening wealth and a zero hurdle.

    Match Portfolio Risk's 252-session convention and cadence controls.
    No opening date is inferred if the initial capital is the worst peak.
    Unlike the manual CSV editor, retain terminal total losses and gains
    above 10,000% where compounded wealth and risk statistics are finite.
    """
    days = _sessions(rows)
    n = len(days)
    gaps = [(b - a).days for a, b in zip(days, days[1:])]
    sparse = max(gaps, default=0) > 4 or sum(gaps) > 2 * len(gaps)
    returns = [r["net_return"] for r in rows]
    benchmark = [r["benchmark_return"] for r in rows]
    peak, worst = 1.0, 0.0
    current_peak = peak_date = trough_date = recovery_date = None
    path = _wealth(returns)
    for row, wealth in zip(rows, path):
        if wealth >= peak * (1 - 1e-13):
            if trough_date and not recovery_date:
                recovery_date = row["date"]
            peak, current_peak = max(wealth, peak), row["date"]
        elif 1 - wealth / peak > worst:
            worst = 1 - wealth / peak
            peak_date, trough_date, recovery_date = current_peak, row["date"], None

    wealth, passive = path[-1], _wealth(benchmark)[-1]
    result = dict(sessions=n, start=rows[0]["date"], end=rows[-1]["date"], sparse=sparse,
                  total_return=wealth - 1, benchmark_total_return=passive - 1,
                  active_total_return=wealth - passive, max_drawdown=worst,
                  peak_date=peak_date, trough_date=trough_date, recovery_date=recovery_date,
                  mean_gross_exposure=mean(r["gross_exposure"] for r in rows),
                  mean_net_exposure=mean(r["net_exposure"] for r in rows),
                  annualized_volatility=None, annualized_downside=None, sharpe=None,
                  sortino=None, tracking_error=None, information_ratio=None, beta=None,
                  correlation=None, tails=[])
    if sparse or n < 30:
        return result

    def ratio(excess, scale):
        return sqrt(252) * mean(excess) / scale if scale > 1e-12 else None

    active = [r - b for r, b in zip(returns, benchmark)]
    vol, bench_vol, tracking = map(stdev, (returns, benchmark, active))
    # Covariance accumulates centered products before dividing by n - 1.
    largest = max(vol, bench_vol, tracking)
    if not isfinite(largest * largest * n):
        raise ValueError("sum of squared deviations outside numeric range")
    downside = sqrt(fsum(min(r, 0) ** 2 for r in returns) / n)
    losses = sorted((-r for r in returns), reverse=True)
    cov = covariance(returns, benchmark)
    if bench_vol > 1e-12:
        result["beta"] = cov / bench_vol ** 2
        if vol > 1e-12:
            result["correlation"] = max(-1, min(1, cov / (vol * bench_vol)))
    result.update(annualized_volatility=vol * sqrt(252), annualized_downside=downside * sqrt(252),
                  sharpe=ratio(returns, vol), sortino=ratio(returns, downside),
                  tracking_error=tracking * sqrt(252), information_ratio=ratio(active, tracking),
                  tails=[_tail(losses, level) for level in (95, 99)])
    return result


def walk_forward(trials, *, train, test, embargo, holdout):
    """Choose on expanding, embargoed prefixes. Reserve the last block once.

    Each trial is a predeclared fixed policy on the same dates. Its test
    score retains that policy's incoming positions. These diagnostics must
    never be chained as returns of a portfolio switching between policies.
    """
    parameters = dict(train=train, test=test, embargo=embargo, holdout=holdout)
    if any(type(k) is not int or k < 1 for k in parameters.values()):
        raise ValueError("positive integer session counts required")
    if not isinstance(trials, dict) or not trials:
        raise ValueError("at least one named trial required")
    names = sorted(_label(key) for key in trials)
    calendar, prefixes = None, {}
    for name in names:
        rows = trials[name]
        days = _sessions(rows)
        if calendar is not None and calendar != days:
            raise ValueError("all trials must cover identical sessions")
        calendar = days
        prefixes[name] = _wealth(row["net_return"] for row in rows)
    boundary = len(calendar) - holdout
    if boundary < train + embargo + test:
        raise ValueError("need a complete development fold and a separate holdout")

    folds = []
    for start in [*range(train + embargo, boundary, test), boundary]:
        stop = len(calendar) if start == boundary else min(start + test, boundary)
        cut = start - embargo
        train_scores = {k: prefixes[k][cut - 1] - 1 for k in names}
        selected = max(names, key=train_scores.get)  # Stable ID tie break.
        test_wealth = {k: _wealth(row["net_return"] for row in trials[k][start:stop])[-1]
                       for k in names}
        test_scores = {k: value - 1 for k, value in test_wealth.items()}
        # Compare unlike window lengths on a geometric per-session basis.
        gap = test_wealth[selected] ** (1 / (stop - start)) - prefixes[selected][cut - 1] ** (1 / cut)
        rank = 1 + sum(score > test_scores[selected] for score in test_scores.values())
        reversal = train_scores[selected] > 0 > test_scores[selected]
        folds.append(dict(train_end=calendar[cut - 1].isoformat(), test_start=calendar[start].isoformat(),
                          test_end=calendar[stop - 1].isoformat(), holdout=start == boundary,
                          selected=selected, train_scores=train_scores, test_scores=test_scores,
                          oos_rank=rank, positive_train_negative_test=reversal,
                          oos_minus_train_per_session=gap))
    return dict(parameters=parameters, trial_count=len(names), folds=folds)
