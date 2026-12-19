# Annual statements and receipt review

In Models open a published issuer and expand Annual statements. Choose the fiscal year end and statement view. The drawer reads the selected issuer’s existing snapshot. It leaves forecasts, saved drafts, exports and source files untouched.

- YEL-TERMINAL-014, YEL-TERMINAL-015, YEL-TERMINAL-016 and YEL-UI-008 cover 25 US-GAAP statement fields across the available annual history. Values preserve reported signs and are in USD. A tag, accession, financial period and eligible date are required. SEC links use the issuer CIK and each line’s accession. The decision cutoff excludes filings on and after that day. A later comparative column may have a later source. This is a review of one published vintage. It cannot reconstruct earlier revisions or certify restatements.
- YEL-TERMINAL-022 and YEL-TERMINAL-023 show year-end leverage and return calculations. ROE and ROA use net income over mean positive equity and assets, respectively. Estimated ROIC uses operating income after estimated tax over average invested capital. The effective tax rate requires positive pretax income and tax between zero and pretax income. Capital here includes current and noncurrent portions of long-term debt plus book equity less cash. Opening and closing balances must be 350–380 days apart and positive. Interest coverage uses operating income. This debt scope excludes other debt definitions. No sector adjustment. Missing inputs withhold a calculation.
- YEL-UI-024 verifies unsaved assumption retention across Terminal issuer changes, browser back and forward, and a return to Models. In the combined checkout with #246 it also exercises the recent issuer command and panel context. Opening a different model or resetting source defaults explicitly replaces the working model.

Run `node tests/test_annual_receipts.cjs` and `python3 tests/browser_annual_receipts.py http://127.0.0.1:PORT/` on a local browser_financials fixture, optionally adding a [synthetic capture](design/review/annual-receipts.png) path. Synthetic placeholders are replaced with valid-format test receipts.

The optional `--archive` test uses the local 19 December Graphite report from 0711967 with the branch UI. Microsoft FY2026 checks include [SEC accession 0001193125-26-323660](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm), $331,839 million revenue, $758,376 million assets, $182,935 million operating cash flow and $66,987 million free cash flow. Net income of $133,749 million over average equity of $392,933 million gives 34.04%. This tests the archived observations and link construction. Original filings, broader coverage, independent QA and owner release remain open.

## Compare published periods

In Models, open the company and expand Annual statements. Select Compare prior year to see both fiscal dates, the signed difference and the change against a positive prior USD amount. Financial rows keep the reported sign. Percentage ratios change in percentage points and multiples in turns. The table withholds a change if there is no eligible adjacent year, a required input is missing or the filing tags differ. Returns that use opening balances require three eligible years to compute a change. Expand the evidence in each row for the exact periods, tags and SEC filing links. Identical tags alone cannot establish economic comparability.

Debt search also accepts an exact ticker or CIK without an upload. It uses the current embedded annual snapshot and only the reported current and noncurrent portions of long-term debt. Both are needed for the sum. Equity must be positive for the multiple. These balances do not identify outstanding bonds, coupons, maturities or municipal disclosures. Optional private instrument and auction files have their own UTC cutoff.

Run node tests/test_filed_comparison.cjs and tests/browser_filed_comparison.py with a loopback report URL. Add --archive for the December 19 SEC archive. MSFT reports USD 331,839,000,000 revenue for June 2026 and USD 281,724,000,000 for June 2025 in the July 29, 2026 filing. The USD 50,115,000,000 increase is 17.79%. The same snapshot supplies USD 9,227,000,000 current and USD 31,067,000,000 noncurrent long-term debt.

For YEL-UI-014 and YEL-UI-008 the active comparison can be downloaded as CSV or XLSX. Each contains the selected filing lines and an input receipt section, including opening balances where used. Values use USD in dollars, percentages as displayed and unrounded numeric changes. Missing calculations stay blank with a reason. These controls exclude private inputs, forecast drafts and provider data. The existing scenario workbook remains separate. This change does not establish PDF parity.

## Historical factor inputs

YEL-QUANT-024, YEL-TERMINAL-014 and YEL-TERMINAL-016. Select Factor history under Annual statements. The period selector sets the most recent fiscal end. Factor filings before applies an exclusive filing cutoff to the retained annual facts. Inspect the inputs for their SEC tags, filing dates and index links.

Growth requires the same tag and an adjacent annual period. Free cash flow subtracts PP&E payments from operating cash. Cash conversion divides operating cash by positive net income. Each percentage requires a positive denominator. Missing evidence stays blank. The latest input date describes the displayed sources, including any prior revenue used for growth. Current source selections cannot reproduce previous editions or historical peer ranks.

Run tests/test_annual_factors_view.cjs and tests/browser_annual_factors_view.py with a loopback URL. Add --archive for Microsoft in the saved December 19 report.
