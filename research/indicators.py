"""Inspectable selection indicators. Missing source inputs never become zero."""
from datetime import date
import math


def selection_indicators(metrics, market_cap=None, cap_date=None, as_of=None):
    from .screening import calculate_factors
    m = metrics['values']
    factors = calculate_factors(metrics)
    fresh = bool(metrics['period_end'] and as_of and
                 0 <= (date.fromisoformat(as_of)-date.fromisoformat(metrics['period_end'])).days <= 540)
    cap_valid = bool(market_cap is not None and math.isfinite(market_cap) and market_cap > 0
                     and cap_date and as_of and 0 <= (date.fromisoformat(as_of)-date.fromisoformat(cap_date)).days <= 30)
    def ratio(n, d):
        return n/d if n is not None and d is not None and d > 0 else None
    def total(keys):
        return sum(m[k] for k in keys) if all(m.get(k) is not None for k in keys) else None
    debt = total(('debt_current','debt_noncurrent'))
    if debt is not None and (m['debt_current'] < 0 or m['debt_noncurrent'] < 0):
        debt = None
    ebitda = total(('operating_income','depreciation_amortization'))
    if m.get('depreciation_amortization') is not None and m['depreciation_amortization'] < 0:
        ebitda = None
    ev = market_cap + debt - m['cash'] if cap_valid and debt is not None and m.get('cash') is not None else None
    history = metrics.get('history', [])[:6]
    growths = [new['values'].get('revenue') / old['values']['revenue'] - 1
               for new, old in zip(history, history[1:])
               if new['values'].get('revenue') is not None and (old['values'].get('revenue') or 0) > 0]
    current_margin = ratio(m.get('operating_income'), m.get('revenue'))
    prior = metrics.get('prior', {})
    prior_margin = ratio(prior.get('operating_income'), prior.get('revenue'))
    values = {
        'revenue_growth_consistency': sum(g > 0 for g in growths) / len(growths) if len(growths) >= 3 and len(growths) == len(history)-1 else None,
        'operating_margin_change': current_margin-prior_margin if current_margin is not None and prior_margin is not None else None,
        'revenue_cagr_3y': factors.get('revenue_cagr_3y'),
        'revenue_cagr_5y': factors.get('revenue_cagr_5y'),
        'roic': factors.get('roic_estimate'), 'fcf': m.get('free_cash_flow'),
        'fcf_consistency': factors.get('fcf_consistency'),
        'operating_margin': ratio(m.get('operating_income'),m.get('revenue')),
        'debt_ebitda': ratio(debt,ebitda),
        'pe': ratio(market_cap,m.get('net_income')) if cap_valid else None,
        'ev_ebitda': ratio(ev,ebitda) if ev is not None and ev > 0 else None,
        'ev_sales': ratio(ev,m.get('revenue')) if ev is not None and ev > 0 else None,
        'earnings_revisions': None, 'insider_ownership': None,
        'momentum': None, 'volatility': None,
    }
    # Ratios used by this funnel require recent annual source figures.
    return {'fresh': fresh, 'values': {k:v if fresh else None for k,v in values.items()},
            'notes': {
                'roic':'Estimated NOPAT / invested capital (debt + equity − cash); average capital when available. Verify tax rate and accounting adjustments.',
                'debt_ebitda':'Reported current + noncurrent long-term debt / (operating income + D&A). Short-term borrowings and leases may be omitted.',
                'ev_ebitda':'EV proxy = dated market cap + long-term debt components − cash; preferred equity and minority interest are not adjusted.',
                'pe':'Dated market cap / positive annual net income; not forward P/E or diluted EPS P/E.',
                'earnings_revisions':'No analyst estimate history connected.',
                'insider_ownership':'No verified beneficial-ownership dataset connected.',
                'momentum':'Historical adjusted prices are required; one daily close is insufficient.',
                'volatility':'Historical adjusted prices are required.',
                'competitive_advantage':'Qualitative, analyst-reviewed evidence; not automatically inferred from ratios.',
            }}
