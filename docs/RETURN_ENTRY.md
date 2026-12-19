# Private return history

Open Portfolio and expand **Enter or paste history**. No file or provider account is required. Enter plain numbers with a decimal point, using tabs or commas and no header. Use ascending YYYY-MM-DD dates for consecutive sessions through the report date. Calendar continuity is the user's responsibility.

- **Session returns (%)** takes the date, flow-adjusted percentage return and optional benchmark percentage return. Enter 1 for one percent.
- **Closing values and flows** takes the date, account value after external flows, signed net external flow at close and an optional positive benchmark total-return index. Begin with one opening row whose flow is zero. Use the same currency and one consistent valuation basis. A deposit is positive and a withdrawal is negative. Exclude intraday flows. The return equals (closing value less flow) divided by the preceding closing value, minus one. The benchmark uses changes between paired levels. Converted returns use 12 decimal places in percentage points.

The existing historical risk functions consume 30–10,000 session returns. Entering observations clears the prior CSV selection. Loading a CSV clears the editor. Clear returns discards both inputs and results. No entry is added to the ledger, uploaded or saved by the editor. The results describe the supplied series only. No live pricing, independent custody reconciliation, automated calendar checks or benchmark entitlements are implied.

YEL-RISK-003, YEL-RISK-004, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009 and YEL-RISK-013. Checks in `tests/test_portfolio_risk.cjs` and `tests/test_return_entry_browser.py`.
