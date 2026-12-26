# Annual cash and operating changes

Under Scan → Annual diagnostics, select a published issuer and load annual facts. Choose an eligible fiscal year end. Changing period clears the manual issuance and market-equity inputs. Selecting another company clears the prior table and SEC links.

The comparison uses the report's latest eligible annual US GAAP facts, in USD, before the displayed cutoff. Adjacent fiscal ends must be 350–380 days apart. Each multi-input result requires matching filing dates and accessions within that period. Comparisons also require matching tags between periods. The review column explains a withheld comparison. Prior fiscal years may contain later restatements. This view does not reconstruct what was known on a previous fiscal year end.

When a filing supplies fiscal starts, each flow must span 350–380 days inclusive. Flows combined in a single period must have consistent starts. For changes and opening-balance calculations, each supplied start must follow the preceding fiscal end by one day when that end is available. A gap or overlap can invalidate a comparison while leaving the individual reported amounts available. Older archives without starts retain the end-date check.

Older annual summaries can store the start separately. A filing receipt that binds the amount, issuer and period must include the start on each flow. A summary date cannot replace a missing or explicitly null start on that receipt. The affected observation drops out of diagnostics and derived comparisons. Independent payments and cash flows can still support free cash flow when an earnings receipt is incomplete.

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

## Comparing earnings after 3M changed its pension accounting

In **Scan → Annual diagnostics**, search for **MMM** or **0000066740**, load the annual facts and choose **2021-12-31**. The [2021 10-K](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/0000066740-22-000010-index.htm) was filed on February 9, 2022. Its annual revision first qualifies for an exclusive cutoff of February 10. [Note 1](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm) explains the retrospective change in how 3M measured fixed income plan assets. The change affected net income. Operating income and operating cash stayed the same.

The following amounts are in USD millions. Net income is attributable to 3M. The opening asset for 2020 is the December 31, 2019 total. The F-score divides earnings by opening assets. Accruals and the DuPont calculation use averages.

| Measure | 2021 | 2020 adjusted | 2020 original |
| --- | ---: | ---: | ---: |
| Net income | 5,921 | 5,449 | 5,384 |
| Operating cash | 7,454 | 8,113 | 8,113 |
| Opening assets | 47,344 | 44,659 | 44,659 |
| Closing assets | 47,072 | 47,344 | 47,344 |
| Operating cash / net income | 1.25891× | 1.48890× | 1.50687× |
| Accruals / average assets | −3.24733% | −5.79112% | −5.93242% |
| Free cash flow | 5,851 | 6,612 | 6,612 |

With complete matched statements, return on opening assets rose from 12.20135% to 12.50634%. Cash conversion fell by 0.22999× and accruals increased by 2.54378 percentage points. Using the original 2020 column alongside the revised 2021 presentation would produce different changes. In that case the panel keeps the eligible individual readings, withholds the ROA improvement flag and dependent F-score, and leaves the conversion and accrual changes blank. The dated note identifies the reason. Each year's cash and earnings still require matching receipts. Free cash flow fell by 11.50938% on either basis.

The December 25 archive contains revised earnings for 2020. Its oldest 3M fiscal year ends in 2020. It lacks the 2019 opening asset, and selected cash and balance sheet facts come from different filings. It supports the cash conversion comparison. It cannot establish the full accrual comparison or ROA improvement. The browser test first checks that archive. It then uses the original and revised SEC columns in memory, including the earlier opening asset, and restores the archive before changing issuers. The market equity entered during this test is an assumed USD 100 billion for the Altman calculation. The reviewed income statements have no separate gross profit line. Only a synthetic unit test supplies that input to isolate the last missing F-score flag.

### Primary evidence and limits

- [FY2020 filed February 4, 2021](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/0001558370-21-000737-index.htm) supplies the original [income](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R2.htm), [balance](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R4.htm), [equity](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R6.htm) and [cash flow](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R9.htm) columns.
- The FY2021 [income statement](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R3.htm), [balance sheet](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R5.htm), [equity statement](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R7.htm) and [cash flows](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R10.htm) provide the later presentation.
- For 2018, the [FY2021 filing](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/mmm-20211231.htm) shows opening retained earnings of 40,684 against the previous 40,636. Note 1 separately describes a reduction of 5 at January 1, 2019. The stated opening change does not reconcile. The adjustment to 2019 income of −53 and the difference of +48 in the opening balances yield −5 at the **end** of 2019. The diagnostics review makes no assumption about an adjusted 2018 opening balance.
- The [annual presentation review](PENSION_PRESENTATION.md) documents the earlier and later 10-K columns. An unfamiliar amended filing needs its own check before a change spanning these years can be used. The separate 2024 discontinued operations restriction continues to apply to its own years and measures.

Run `node --test tests/test_pension_diagnostics.cjs` and `python3 tests/browser_pension_diagnostics.py http://127.0.0.1:8765/` with the December 25 archive on loopback and the current application scripts. These checks cover YEL-CORE-007, YEL-CORE-008, YEL-CORE-012, YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-020, YEL-TERMINAL-021, YEL-TERMINAL-022, YEL-TERMINAL-030 and YEL-TERMINAL-031.
