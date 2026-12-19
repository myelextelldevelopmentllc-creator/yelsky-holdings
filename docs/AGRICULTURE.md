# Agricultural data in Macro

YEL-INTEL-035 and YEL-MACRO-070 · developer evidence · local files only

Open Markets, banking, sector exposure and physical activity. Use the existing [release file conventions](RELEASE_ANALYSIS.md). Each file contains analysis, definition (source, units and population), adjustment and rows. Each row includes area, category, period, source and known (first available ISO date). A revision replaces an earlier record with the same grouping key only after its own knowledge date. Keep suppressed values null.

## Yield seasons

Use the same numerical years, region, crop and yield fields as Yield validation. Supply targetYears with two to ten distinct seasons. The reader recomputes each training set at the earlier of the cutoff or December 31 before the target season. Results hold out the entire region as well as the target season. Eligible regions have at least one available prior observation. Actuals use the selected knowledge date. Mean error is forecast minus observed. A null error means no eligible comparison. Repeat any season in Yield validation to inspect the regional rows.

### Historical test with official vintages

From USDA NASS Crop Production annual summaries, take **peanut yield per harvested acre in pounds** from the state yield columns on the cited pages. Exclude the US total. Use the same 11 states reported in the 2021 edition throughout. Missouri lacks that earlier history. Preserve New Mexico as missing after discontinuation. Use all three seasons per edition, with the release date as known, for 165 dated cells including unavailable entries.

| Release | Seasons | Table |
|---|---|---|
| 2022-01-12 | 2019–2021 | [2021 summary p. 47](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/sn00c1252/g158cj98r/cropan22.pdf#page=47) |
| 2023-01-12 | 2020–2022 | [2022 summary p. 46](https://downloads.usda.library.cornell.edu/usda-esmis/files/k3569432s/9306v916d/wm119139b/cropan23.pdf#page=46) |
| 2024-01-12 | 2021–2023 | [2023 summary p. 46](https://release.nass.usda.gov/reports/cropan24.pdf#page=46) |
| 2025-01-10 | 2022–2024 | [2024 summary p. 46](https://release.nass.usda.gov/reports/cropan25.pdf#page=46) |
| 2026-01-12 | 2023–2025 | [2025 summary p. 46](https://release.nass.usda.gov/reports/cropan26.pdf#page=46) |

With targetYears [2023, 2024, 2025] at 2026-01-12, the JavaScript calculation, separate Python calculation and local Chromium run agreed. Three error columns use lb per harvested acre.

| Season | Training rows per holdout | Matched | MAE | RMSE | Mean error | Within P10–P90 |
|---|---:|---:|---:|---:|---:|---:|
| 2023 | 30 | 11 | 820.000 | 1091.175 | 269.091 | 6/11 |
| 2024 | 40 | 10 | 671.500 | 875.361 | 41.500 | 7/10 |
| 2025 | 40 | 10 | 500.500 | 699.441 | 129.500 | 8/10 |

Moving the cutoff back to 2025-01-10 changes 2024 MAE to 705.500 using earlier outcomes and leaves 2025 unscored. The prior two-edition replay in RELEASE_ANALYSIS.md gave 484.000 for 2025 with 30 training records per holdout. Here 2020 observations available in the older releases increase training to 40. The two results answer different input histories. Material errors and changing sample coverage limit interpretation. A peer band has no guaranteed coverage. No predictive suitability or production model acceptance is claimed.

## Crop progress

Use a regional crop as category and observation day as period. Supply seasonStart and seasonEnd as ISO dates, stage (such as planted or harvested), cropClass, classification confidencePct, coveragePct, progressPct and ndvi. Use null for missing numbers. NDVI requires positive coverage and falls between −1 and 1. The reader shows the weekly change in percentage points for the same area, crop, season, stage and class exactly seven days apart. It never infers planted acreage, yield or crop health.

Optional outcomes use the annual Yield validation row format. An eligible annual observation joins by area, crop and end-of-season calendar year. Supply a single harvest per area, crop and year on this basis. Outcomes may repeat across stages and dates. They do not enter a forecast. Verify classification, coverage, seasonal geography and proxy quality with authorized observations before use.

## Farmland

Supply one declared set of expectedStrata names and a consistent weighting basis per file. Use a four-digit year string, region in area, farm type in category, landClass, stratum, positive acreage weight, valuePerAcre, annual rentPerAcre and uncertainty (published text or null). Use comparable aggregate survey cells only, with a common currency and per-acre basis. Each annual group requires all strata and their weights. Suppression withholds the affected mean. Gross rent percent is 100 times weighted rent divided by positive weighted land value. The reader preserves each source uncertainty and does not infer a combined survey error. No parcel or business valuation is provided.

Run `node tests/test_agriculture.cjs` and `python3 tests/browser_agriculture.py http://127.0.0.1:8765/` on the local financials fixture. [Synthetic crop progress capture](design/review/agriculture.png). Live access, full provider validation, farmer confidentiality and independent QA remain open. No survey microdata or credentials belong in the extract.
