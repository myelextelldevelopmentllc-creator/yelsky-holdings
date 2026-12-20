# SEC period comparison

Under Valuation, open a company and select **Quarter, fiscal year and trailing cash flow**. This view uses the current published model company and report cutoff. The calendar day of filing is excluded following the existing annual and quarterly producers. Annual and interim amounts show their respective period ends. The SEC links use each receipt's own accession. Expand Sources for the US-GAAP tags and interim dates.

A derived fourth quarter subtracts the filed nine-month value from the fiscal year amount only for a matching USD flow, matching tag and successive annual periods. The nine-month interval begins the day after the previous year ended and must leave 75–105 days. No residual is computed for balances. This calculation can include year-end adjustments. A 10-Q may instead be newer than the annual data. Do not treat its three-month result as a fourth quarter.

Trailing cash flow uses the published matched-interim series. The current receipts must match the 10-Q, current period and fiscal start. The prior comparison must have dated receipts. The FY plus current YTD less comparable YTD free cash flow must equal both published trailing FCF and trailing operating cash less capex. Select **Trailing statements** for the separate US-GAAP calculation. The latest completed fiscal year stands on its own if it is newer than the interim filing. Otherwise, each row starts with a verified annual period and adds the current fiscal YTD, then subtracts the comparable prior YTD reported in that same 10-Q or 10-Q/A. For Q1, the three-month duration is the YTD. Expand **Receipts** to see the dates, tag and filing index for each input.

The three amounts must use the same issuer, US-GAAP tag and USD basis. Both YTDs start at their respective fiscal boundaries. Annual and trailing periods span 350–380 days. The interim spans must both be 75–105, 165–205 or 255–285 days and differ by at most seven days to accommodate 52/53-week years. A receipt with a contradictory filing date or a later restatement cannot stand in for a matched comparison. Identical repeated SEC frames count once. Conflicting values, ambiguous periods, balances and negative PP&E outlays are excluded. Missing inputs stay missing. When a separate published cash-flow series conflicts with the reconstructed totals, the view flags the discrepancy and withholds trailing FCF. This view covers selected US-GAAP flows. International statements and unaudited assumptions about missing data remain outside this evidence.

## Filing checks

Each row below uses amounts reported in USD millions, with the payment magnitude for capex. The view displays dollars.

| Company and through date | Fiscal revenue | Current YTD | Prior YTD | Trailing revenue | Trailing operating cash | Trailing capex | Trailing FCF |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Microsoft, 2026-09-30 | 331,839 | 92,279 | 77,673 | 346,445 | 195,878 | 135,921 | 59,957 |
| Apple, 2026-06-27 | 416,161 | 364,357 | 313,695 | 466,823 | 146,724 | 10,041 | 136,683 |

- Microsoft [FY 2026 10-K](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) and [FY 2027 first-quarter 10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm), filed July 29 and October 28, 2026. Use an October 29 cutoff or later for the quarter.
- Apple [FY 2025 10-K](https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm) and [FY 2026 third-quarter 10-Q](https://www.sec.gov/Archives/edgar/data/320193/000032019326000020/aapl-20260627.htm), filed October 31, 2025 and July 31, 2026. Use an August 1, 2026 cutoff for this example. The later annual filing changes the latest fiscal year.

## Developer checks

YEL-TERMINAL-014, YEL-TERMINAL-015, YEL-TERMINAL-016, YEL-TERMINAL-017 and YEL-UI-008. Run `node tests/test_period_bridge.cjs`, `node tests/test_annual_receipts.cjs`, then `python3 tests/browser_period_bridge.py http://127.0.0.1:9332/` on the synthetic SEC fixture. For the December 19 archive from 07119672daf2c5ab6790446a2f717b5438494ffd with this UI, append `--archive`. A new report built from those SEC inputs with comparative facts also needs `--receipts`. Run `python3 -m unittest discover -s tests -p test_filing_view.py` to check selection and report serialization.

[Rendered Apple comparison](design/review/period-bridge.png) · [FY receipt](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm) · [Interim receipt](https://www.sec.gov/Archives/edgar/data/320193/000032019326000020/0000320193-26-000020-index.htm). Revenue in USD millions gives 478,834 − 364,357 = 114,477 derived Q4. Microsoft trailing free cash flow gives 66,987 + 18,633 − 25,663 = 59,957, equal to 195,878 − 135,921. Archive checks do not independently authenticate the original filing documents. Independent QA remains pending.
