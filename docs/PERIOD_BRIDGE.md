# SEC period comparison

Under Valuation, open a company and select **Quarter, fiscal year and trailing cash flow**. This view uses the current published model company and report cutoff. The calendar day of filing is excluded following the existing annual and quarterly producers. Annual and interim amounts show their respective period ends. The SEC links use each receipt's own accession. Expand Sources for the US-GAAP tags and interim dates.

A derived fourth quarter subtracts the filed nine-month value from the fiscal year amount only for a matching USD flow, matching tag and successive annual periods. The nine-month interval begins the day after the previous year ended and must leave 75–105 days. No residual is computed for balances. This calculation can include year-end adjustments. A 10-Q may instead be newer than the annual data. Do not treat its three-month result as a fourth quarter.

Trailing cash flow uses the published matched-interim series. The current receipts must match the 10-Q, current period and fiscal start. The prior comparison must have dated receipts. The FY plus current YTD less comparable YTD free cash flow must equal both published trailing FCF and trailing operating cash less capex. Other trailing statement lines require prior interim receipts absent from the current payload. Selected US-GAAP lines cannot establish full international coverage.

## Developer checks

YEL-TERMINAL-014, YEL-TERMINAL-015, YEL-TERMINAL-016, YEL-TERMINAL-017 and YEL-UI-008. Run `node tests/test_period_bridge.cjs`, `node tests/test_annual_receipts.cjs`, then `python3 tests/browser_period_bridge.py http://127.0.0.1:9332/` on the synthetic SEC fixture. For the December 19 archive from 07119672daf2c5ab6790446a2f717b5438494ffd with this UI, append `--archive`.

[Rendered Apple comparison](design/review/period-bridge.png) · [FY receipt](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm) · [Interim receipt](https://www.sec.gov/Archives/edgar/data/320193/000032019326000020/0000320193-26-000020-index.htm). Revenue in USD millions gives 478,834 − 364,357 = 114,477 derived Q4. Microsoft trailing free cash flow gives 66,987 + 18,633 − 25,663 = 59,957, equal to 195,878 − 135,921. Archive checks do not independently authenticate the original filing documents. Independent QA remains pending.
