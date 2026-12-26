# Annual cash and operating changes

Under Scan → Annual diagnostics, select a published issuer and load annual facts. Choose an eligible fiscal year end. Changing period clears the manual issuance and market-equity inputs. Selecting another company clears the prior table and SEC links.

The comparison uses the report's latest eligible annual US GAAP facts, in USD, before the displayed cutoff. Adjacent fiscal ends must be 350–380 days apart. Each multi-input result requires matching filing dates and accessions within that period. Comparisons also require matching tags between periods. The review column explains a withheld comparison. Prior fiscal years may contain later restatements. This view does not reconstruct what was known on a previous fiscal year end.

When a filing supplies fiscal starts, each flow must span 350–380 days inclusive. Flows combined in a single period must have consistent starts. For changes and opening-balance calculations, each supplied start must follow the preceding fiscal end by one day when that end is available. A gap or overlap can invalidate a comparison while leaving the individual reported amounts available. Older archives without starts retain the end-date check.

An explicit fiscal-year CIK must match the selected issuer, including the oldest year used for opening assets. The diagnostics panel rejects a mismatched history. When used separately, the cash table withholds affected cells and comparisons. Older years without a CIK remain eligible under the report's issuer. Numeric CIKs and equivalent zero-padded strings identify the same issuer.

- Growth is percentage change from a positive USD base. Changes in percentage margins are percentage points. Ratio changes are differences.
- Gross and operating margin divide the corresponding numerator by positive revenue. Cash conversion divides cash from operations by positive earnings.
- Free cash flow subtracts nonnegative PP&E payments from cash from operations. A negative payment needs review. If the report contains a derived value, it must equal the difference. A conflicting stored amount, an explicit null or an exclusion blocks that period and its changes. An older receipt with no stored result can still support the formula.
- Working capital subtracts current liabilities from current assets. Current ratio requires positive current liabilities. Accruals divide net income less operating cash by average assets from two adjacent annual periods.
- The F-score uses opening assets for return on assets and turnover. The leverage signal divides noncurrent debt by average assets. Zero debt is valid. Negative debt in either year leaves that signal and the composite score incomplete. The other signals remain available when supported.

The [Microsoft FY2026 Form 10-K](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) supplies both annual columns for the regression replay. The filing shows a cash outflow in parentheses. The test uses its magnitude for the XBRL payment input. The pro forma listing environment is local. No real-time or vintage-archive coverage is inferred.

The [NVIDIA FY2026 Form 10-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm) reports two 52-week years ending January 25, 2026 and January 26, 2025. The equity statement records common stock issuance, so the replay selects **Yes**. The [FY2025 Form 10-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581025000023/nvda-20250126.htm) supplies the older opening assets of $65,728 million at January 28, 2024. These inputs produce 3 of 9 signals. FY2026 accruals are ($120,067 million − $102,718 million) divided by $159,202 million in average assets, or 10.89748%. The summary displays the decimal ratio and the cash table displays the percentage.

Checks cover YEL-TERMINAL-018, 019, 020, 021, 024, 025 and 031 in `tests/test_annual_cash_checks.cjs`, `tests/test_annual_cash_desktop.py` and `tests/test_annual_score_starts.cjs`. Shifted dates and negative debt in the score tests are synthetic controls.


## Changes in the scope of reported operations

The score and cash table use the same eligible receipts as the annual statements. A documented change in the scope of operations can leave two valid amounts on incompatible bases. Keep the amounts in their respective columns and withhold the change, affected flags and composite score. For example, 3M separated discontinued operations in its [FY2024 reconciliation](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm). The February 5, 2025 publication must be available before its revised column is used. An operating segment cannot supply an issuer-wide denominator.

Run `node --test tests/test_cash_score_evidence.cjs` to check stored results, mismatched sources and withheld comparisons. The source-receipt readers remain necessary to establish which historical columns were published and when.

## Listing search and reporting scope

Search by ticker, company name or CIK. Exact ticker or CIK matches come first. The selector shows the exchange and legal issuer for each listing. Use **More listings** or **Previous listings** to inspect every page of 100. Changing the page, issuer or search clears earlier results and assumptions.

A company can show continuing sales alongside consolidated earnings and cash. In its [2024 financial statements](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm), 3M disclosed that cash flows include discontinued operations and presented income from those operations separately. Its recast sales for 2022 through 2024 exclude that business. Using the recast sales against assets including the business can distort turnover. The panel withholds the turnover signal and F-score when either compared year has this scope issue. The Altman proxy checks the current year's revenue and operating income against that year’s total assets and capital. A mixed prior year alone does not invalidate the current year's standalone proxy.

The panel preserves supported standalone cash flows. For example, 3M reported $1,819 million in operating cash and $1,181 million in PP&E payments for 2024. The difference is $638 million. The report does not attribute this entire cash flow to continuing operations.

The numerical tests in tests/test_score_scope.cjs use an explicitly assumed market value to exercise the proxy. tests/browser_score_scope.py checks the dated archive, issuer changes, keyboard navigation and comparison on seven widths. tests/test_diagnostic_listing_access.cjs verifies page completeness and identity selection.
