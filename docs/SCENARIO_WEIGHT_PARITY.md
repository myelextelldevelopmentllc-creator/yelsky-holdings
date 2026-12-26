# Custom scan precision

YEL-QUANT-001, YEL-QUANT-019, YEL-QUANT-020, YEL-QUANT-021 and YEL-QUANT-025

In EQS, choose a saved strategy and expand **Customize factor weights**. Only the custom scenario is reweighted. Saved ranks, saved components and the underlying cohort remain unchanged.

Weights are nonnegative ratios. To remove residue from changing units, the browser uses 15 significant decimal digits per relative weight. An entered zero excludes the factor. A missing percentile with positive weight counts toward the configured total and is excluded from the covered numerator and denominator. A measured zero is a real percentile. Require positive covered weight and the saved coverage floor with the existing 0.00000001 tolerance. Keep the published percentiles as given. Use integer arithmetic for the ratios and round the final nonnegative score once to two decimal places, with exact halves rounded up. Apply the minimum to that score, then sort by score descending, ticker and exchange. The exported criteria keep the entered weights.

For example, a covered weighted sum of 1,286.95 and weight of 14 gives exactly 91.925. The custom score is 91.93 at either 1× or 3× scale. A saved, unmodified strategy can differ because the original run may use another convention or omit a factor that does not have current evidence. This calculation is a ranking exercise, with no prediction of future return.

## Checks

Run `node --test tests/test_scenario_weight_parity.cjs`, `node tests/test_desktop_weight_coverage.cjs` and `node tests/test_workbench_js.cjs`. The scenario checks include adjacent boundary inputs, decimal weights, changing input order and independent integer expectations.

For the preserved December 25, 2026 SEC snapshot ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74, run `python3 tests/browser_scaled_weights.py http://127.0.0.1:PORT/` on a local comparison build. Seven widths exercise 13 CSV downloads each. The threshold checks use SNWV, SYNA, JBL, VMD and TPR. With descending Growth weights after the dated receipt exclusions, AMBA at 80.89 precedes ADSK at 80.88, independent of weight scale. Do not infer the same ranks on a refreshed universe.
