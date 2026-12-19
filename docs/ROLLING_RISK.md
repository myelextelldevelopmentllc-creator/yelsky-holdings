# Local return scenarios

In Risk, import an authorized daily return file, expand **Monte Carlo and walk-forward risk**, check the parameters and run the scenarios. Returns are simple percentages in ascending order. The existing history validator rejects dates after the report cutoff, duplicates, invalid returns and incomplete pairs. The analyst must verify the trading calendar and corporate-action basis. No market feed, trade or order integration is involved.

## Delta from the inventory in #249

| ID | Implementation supplied here | Limits for independent review |
|---|---|---|
| YEL-RISK-002 | Cumulative portfolio, benchmark and cost contributions in units of starting wealth | Two sleeves only. Sector and security attribution remains open. |
| YEL-RISK-006 | Seeded 2,000-path historical bootstrap with return quantiles and loss frequency | Independent daily samples. No serial structure or unobserved shocks. |
| YEL-RISK-010 | Long-only two-asset minimum-variance target | No multi-asset solver or return target. |
| YEL-RISK-012 | Rolling benchmark beta on matched observations | One observed market factor. |
| YEL-RISK-014 | Daily targets, prior drift and one-way turnover | Analytical simulation only. |
| YEL-RISK-016 | Net historical portfolio path and original series over identical test dates | Uses supplied returns without a historical security master. |
| YEL-RISK-017 | Prior-window training followed by one held-out session | Fixed window, no parameter search. |
| YEL-RISK-019 | Separate daily beta hedge using prior returns | Zero financing and trading costs for the overlay. |
| YEL-RISK-025 | Adjustable one-way friction on simulated rebalancing | Sensitivity only. No measured spreads, commissions or market impact. |

Six of these rows were Missing in the pinned inventory. YEL-RISK-014, YEL-RISK-016 and YEL-RISK-017 had offline planning or replay paths. Check the CSV for the exact baseline.

The first training window uses the first 20–252 observations. Each target uses only observations ending before the test day. The portfolio weight is the benchmark variance less covariance divided by the variance of the spread, clipped to [0, 1]. A tie keeps the previous drifted position. The initial position is entirely in the supplied portfolio. Absolute change in weight times the one-way basis-point assumption is deducted before investing the balance. The next day's starting weight is the post-return portfolio fraction. The cumulative signed contributions add to net return. The beta hedge is unavailable when benchmark variance vanishes or a return wipes out the hedge account.

Developer evidence includes `node tests/test_rolling_risk.cjs`, `node tests/test_portfolio_risk.cjs` and `python3 tests/browser_rolling_risk.py http://127.0.0.1:9143/` on the synthetic HTTP fixture. The [Chromium capture](design/review/rolling-risk.png) uses alternating synthetic returns. Verify the cost sign, conditioning date, singular cases and seeded replay independently.
