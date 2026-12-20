# Annual cash and operating changes

Under Scan → Annual diagnostics, select a published issuer and load annual facts. Choose an eligible fiscal year end. Changing period clears the manual issuance and market-equity inputs. Selecting another company clears the prior table and SEC links.

The comparison uses the report's latest eligible annual US GAAP facts, in USD, before the displayed cutoff. A prior year is comparable only if its period end falls 345–385 days earlier. Each multi-input result requires matching filing dates and accessions within that period. Comparisons also require matching tags between periods. The review column explains a withheld comparison. Prior fiscal years may contain later restatements. This view does not reconstruct what was known on a previous fiscal year end.

- Growth is percentage change from a positive USD base. Changes in percentage margins are percentage points. Ratio changes are differences.
- Gross and operating margin divide the corresponding numerator by positive revenue. Cash conversion divides cash from operations by positive earnings.
- Free cash flow subtracts nonnegative PP&E payments from cash from operations. A negative payment needs review.
- Working capital subtracts current liabilities from current assets. Current ratio requires positive current liabilities. Accruals divide net income less operating cash by average assets from two adjacent annual periods.

The [Microsoft FY2026 Form 10-K](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) supplies both annual columns for the regression replay. The filing shows a cash outflow in parentheses. The test uses its magnitude for the XBRL payment input. The pro forma listing environment is local. No real-time or vintage-archive coverage is inferred.

Checks cover YEL-TERMINAL-018, 019, 020, 021, 024, 025 and 031 in `tests/test_annual_cash_checks.cjs` and `tests/test_annual_cash_desktop.py`.
