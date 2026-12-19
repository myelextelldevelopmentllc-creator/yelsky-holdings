# Dated markets, banking and physical activity

In Macro open Markets, banking, sector exposure and physical activity. Select an analysis for its measures, units and frequency. Supply a normalized aggregate file under 5 MB with no more than 10,000 observations. Use an exact analysis label, a definition covering the source series, geography, denominator, units and methodology, adjustment describing seasonal treatment, and rows. Each row requires area, category, period, known and source. Use one definition and adjustment per file. Verify comparable scopes before loading. Exclude suppressed records unless explicitly nullable. No ingestion, retention rights, completeness or live feed inferred.

Synthetic example

```json
{"analysis":"Credit cycle","definition":"Synthetic national panel","adjustment":"NSA","rows":[
{"area":"US","category":"All","period":"2024-Q4","known":"2025-03-01","source":"Synthetic","lendingGrowth":1,"spreadBp":100,"delinquency":2},
{"area":"US","category":"All","period":"2025-Q1","known":"2025-05-31","source":"Synthetic","lendingGrowth":-1,"spreadBp":150,"delinquency":3}]}
```

Known is the first public date of that version. Each area, category and period uses its latest eligible revision. Gaps suppress changes. Use a date after market close. No intraday backtesting. The filter applies to calculated rows, leaving the reference set intact.

| ID | Interpretation |
|---|---|
| YEL-MACRO-030 | Permit and start levels and annual changes at the same monthly rate basis. |
| YEL-MACRO-031 | Monthly and annual differences in index points. |
| YEL-MACRO-038 | Monthly sector returns regressed on market returns with intercept. Require 12 consecutive months, same currency and adjustment convention and measurable market variance. |
| YEL-MACRO-039 | Change in repo rates in basis points and volumes against the previous supplied date by desk, tenor and instrument. |
| YEL-MACRO-040 | Weekly net primary dealer positions. No substitution for missing week. |
| YEL-MACRO-041 | Watch means negative annual lending growth, a widening spread and rising delinquency together. No recession classification. |
| YEL-MACRO-045 | Factory energy use per calendar day is a proxy. Partial months excluded. |
| YEL-MACRO-046 | Year-over-year wages and headcount. Industry mix can change either. |
| YEL-INTEL-026 | Noncurrent share of loans, loans to deposits and annual deposit growth. No solvency rating. |
| YEL-RISK-022 | CET1 depletion in basis points. Supply one scenario, method, exercise, horizon and starting quarter. Check report restatements before comparing banks. |
| YEL-INTEL-027 | Crop yield is production divided by positive harvested area. No scaling across incompatible unit definitions. |
| YEL-INTEL-028 | Full day grid balance, including 23/25-hour clock days. Generation less load is not an interchange estimate. |
| YEL-INTEL-029 | Disaster loss intervals and reported death counts. Category must uniquely identify event and estimate basis. No totals across events. |
| YEL-INTEL-035 | Peer median baseline and validation, below. |

### Yield validation

Set targetYear to the season to predict. Use one official crop and consistent yield unit, region in area, crop in category, integer season in period and observed yield in yield. Nulls are unavailable. For each region with an eligible historical observation, remove that entire region from training. Fit the median of the other regions in the five preceding seasons using only releases known before the target year and by the selected cutoff. Require ten observations, three other regions and three seasons. P10–P90 are empirical nearest-rank peer bounds, without a guaranteed coverage probability. Report forecast less observed, MAE, RMSE and observed coverage of that band. Actuals use the selected cutoff and may be revised. The synthetic controls check isolation. Official regional backtesting and model acceptance remain pending.

[Chromium fixture](design/review/release-analysis.png) · tests/test_release_analysis.cjs · tests/browser_release_analysis.py
