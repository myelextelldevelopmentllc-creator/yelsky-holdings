# Synthetic hedge overlays · YEL-QUANT-014

In Risk load daily portfolio returns, then open Hedge candidates. Supply a local CSV with header date,AAA,BBB and rows of YYYY-MM-DD,AAA return in percentage points,BBB return in percentage points. Use distinct uppercase identifiers and the same currency, adjustment basis, sessions, and point-in-time universe as the portfolio. Maximum 30 candidates and 5 MB. A blank training observation excludes that candidate. A blank test observation withholds only the test result. There is no calendar reconstruction or inference of tradability.

The first N sessions (minimum 20) set an overlay ratio of negative covariance of the portfolio and candidate divided by candidate variance. Clip to [−1,1] and keep constant relative to NAV. Rank by training variance reduction, breaking ties by identifier. The final sessions (minimum 10) measure the same ratio of variances independently. Reduction equals one minus residual variance divided by unhedged variance. Negative reduction indicates higher risk. A zero variance denominator is unavailable. Each candidate is analyzed separately before rebalancing costs, collateral, financing, borrow and slippage. No hedge is placed.

Synthetic reference case · a candidate returning twice the portfolio return gives a −50% overlay. If the relationship reverses in the reserved interval, variance quadruples and reduction is −300%. That reversal must not change the original ordering.

[Desktop test](design/review/hedge-candidates.png) · tests/test_hedge_candidates.cjs · tests/browser_hedge_candidates.py. Quant methodology review remains open.
