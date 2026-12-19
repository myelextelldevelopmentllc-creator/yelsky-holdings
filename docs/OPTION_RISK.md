# European options research

YEL-TERMINAL-061, YEL-RISK-023 and YEL-RISK-024. Under Risk open Options. A private JSON snapshot (5 MB maximum) uses one underlying, currency and synchronized close. No provider, broker, persistence or execution. Check rights, session dates, corporate actions, quote quality and the contract deliverable before use.

Supply date, known (knowledge date), marketClose label, instrument, source, currency, exercise (European), spot, ratePct, dividendPct and 1–250 quotes. Each quote requires id, expiry, strike, side (Call or Put), bid and ask per unit, signed integer quantity and positive integer multiplier. Zero lots are observations. Dates use YYYY-MM-DD.

Black–Scholes–Merton uses ACT/365 to the same clock, flat continuously compounded rate and continuous dividend yield. The midpoint must lie strictly within the model bounds. Check same-expiry vertical slopes, convexity and paired bid/ask parity. These diagnostics do not prove an arbitrage or validate calendar spreads. Invert by bisection over 0.01% to 500% annual volatility. Reject unstable inversions. Skew is high strike minus low strike IV in percentage points, separately by expiry and side. No extrapolation or filled surface.

Per-unit delta and gamma are spot derivatives. Vega and rho are per percentage point, theta per calendar day. Multiply by signed lots and multiplier for portfolio totals. Shock P&L fully reprices at unchanged time, rates and yield with a percentage spot move and additive volatility points. Withhold totals for unsolved held contracts and shock P&L for nonpositive shocked volatility. Bid/ask costs, discrete dividends and early exercise are outside this model.

Optional windows have instrument, marketClose, expiry, known, source, complete (true) and consecutive closes with date and value. Only same-day known estimates pair with a later released outcome. Require matching spot, contract horizon and clock. Realized percent is 100 times the square root of summed squared log returns divided by elapsed years inside the root. This is an ex-post comparison with individual contract IV. Calendar completeness is user-attested. No licensed volatility index is reproduced.

## Reproduce

Run `node tests/test_option_risk.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_option_risk.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/option-risk.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
