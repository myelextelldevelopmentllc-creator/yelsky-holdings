# Portfolio return history

## Federal Reserve observations

In Portfolio, choose **EUR vs GBP · Jan–Feb 2025** to compare changes in the US dollar value of one euro with one pound sterling. This opens a historical series without an import or personal token. Expand the H.10 source table to inspect each observation, its release date and a link to the Federal Reserve Board. Only editions published strictly before the report date are eligible. A date without an observation contributes no rate. A holiday or missing value never becomes a flat return.

The nine [H.10 releases](https://www.federalreserve.gov/releases/h10/) from January 6 to March 3, 2025 cover January 2 through February 28. Forty paired noon rates yield 39 simple returns, each calculated as the change in rate divided by the preceding paired rate. The three ND rows do not enter those pairs. Results describe historical spot currency changes only. They exclude interest, transaction costs and private account positions. A switch to the public series preserves unsubmitted private text locally. Editing or clearing inputs removes the public results and sources.

## Private observations

Open Portfolio and expand **Enter or paste history**. No file or provider account is required. Enter plain numbers with a decimal point, using tabs or commas and no header. Use ascending YYYY-MM-DD dates for consecutive sessions through the report date. Check that the dates represent consecutive sessions on the relevant market calendar.

- **Session returns (%)** takes the date, flow-adjusted percentage return and optional benchmark percentage return. Enter 1 for one percent.
- **Closing values and flows** takes the date, account value after external flows, signed net external flow at close and an optional positive benchmark total-return index. Begin with one opening row whose flow is zero. Use the same currency and one consistent valuation basis. A deposit is positive and a withdrawal is negative. Exclude intraday flows. The return equals (closing value less flow) divided by the preceding closing value, minus one. The benchmark uses changes between paired levels. Converted returns use 12 decimal places in percentage points.

The existing historical risk functions consume 30–10,000 session returns. Entering observations clears the prior CSV selection. Loading a CSV clears the editor. Clear returns discards both inputs and results. No entry is added to the ledger, uploaded or saved by the editor. The results describe the supplied series only. No live pricing, independent custody reconciliation, exchange calendar certification or benchmark entitlements are implied.

## Interpreting results

The report gives compounded returns, the benchmark difference in percentage points, and peak, trough and first recovery of the worst drawdown where observed. The interval check includes an opening valuation when supplied. It counts intervening weekdays, including possible holidays. If any gap exceeds four calendar days or the mean interval exceeds two calendar days, the report retains observed wealth and drawdown but suppresses daily risk, annualized metrics, rolling analysis and hedge estimates. Shorter intervals cannot prove calendar completeness. Session-based estimates assume 252 sessions per year. The small H.10 sample gives particularly limited evidence about tail risk.

Choose a loss horizon of 1, 5, 10 or 21 sessions. Each longer horizon compounds consecutive returns over every overlapping window, so estimates share observations. Loss is one minus the product of the return factors. Historical VaR selects rank ceil(confidence × window count) in ascending losses. Expected shortfall averages the worst (1 − confidence) × window count results with proportional weight on the boundary. With less than one window of tail weight both estimates reduce to the single worst outcome. Positive losses and negative losses (gains) retain their signs. Changing input starts at one session.

YEL-RISK-003, YEL-RISK-004, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009 and YEL-RISK-013. Checks in `tests/test_portfolio_risk.cjs` and `tests/test_return_entry_browser.py`.
