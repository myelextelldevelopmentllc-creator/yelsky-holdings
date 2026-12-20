# Agricultural data in Macro

YEL-INTEL-027, YEL-INTEL-035 and YEL-MACRO-070 · developer evidence

## USDA NASS corn for grain · YEL-INTEL-027 and YEL-INTEL-035

Open Macro → USDA NASS · Corn for grain history. Select a state and a
knowledge date. The page includes a historical archive with the report.
No account, request to USDA or file import is needed to inspect the numbers.
Only following an edition link opens the source PDF.

The [USDA NASS citation policy](https://www.nass.usda.gov/Data_and_Statistics/Citation_Request/index.php)
covers public domain statistics. The source is USDA National Agricultural
Statistics Service, Crop Production annual summaries, corn for grain, yield
per harvested acre in bushels. These figures are historical observations.
The archive has no automatic refresh.

| Released | Seasons | Original USDA NASS table |
|---|---|---|
| 2022-01-12 | 2019–2021 | [2021 summary p. 11](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/sn00c1252/g158cj98r/cropan22.pdf#page=11) |
| 2023-01-12 | 2020–2022 | [2022 summary p. 10](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/9306v916d/wm119139b/cropan23.pdf#page=10) |
| 2024-01-12 | 2021–2023 | [2023 summary p. 10](https://esmis.nal.usda.gov/usda-esmis/files/k3569432s/ns065v292/tm70ph00b/cropan24.pdf#page=10) |
| 2025-01-10 | 2022–2024 | [2024 summary p. 10](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/nk324887m/qn59s0097/cropan25.pdf#page=10) |
| 2026-01-12 | 2023–2025 | [2025 summary p. 10](https://esmis.nal.usda.gov/sites/default/release-files/795725/cropan26.pdf#page=10) |

In `research/nass_corn.json`, each group of three arrays follows publication
order from the first season through the next two. Each array follows the 48
state rows, excluding the national total. Each reported yield multiplied by
grain acreage in thousands equals production in thousands of bushels for all
615 numeric entries. The 105 unavailable cells stay null. The reader selects
the latest eligible edition for each season. Revision equals the difference
from the earliest retained estimate, with no comparison on a single edition.
The report builder excludes later editions from the payload.

Choose **Harvest and production** for grain acres and output, each in
thousands. These two columns come from the same USDA edition as the yield.
The area links open the previous PDF page containing harvested acres.
Year-over-year change compares production against the preceding season
available at the cutoff. It is undefined if either season is missing.
All 15 state sums for harvested area and all 15 for output match the
published US totals. No silage or planted-area values enter these measures.

Seasonal errors use the same regional holdouts as Yield validation below.
The five-season training window ends on December 31 before the season and
uses only data available by that date. The target state is excluded in every
training year. The published view shows comparisons only after outcomes
are available. The all-state summary includes 41 matched states per year,
even when the selected state has no estimate. The band is empirical.

| Season | MAE | RMSE | Mean error | In P10–P90 |
|---|---:|---:|---:|---:|
| 2023 | 22.146 | 27.435 | −4.683 | 31/41 |
| 2024 | 30.585 | 38.143 | 4.390 | 26/41 |
| 2025 | 23.378 | 29.230 | −5.329 | 35/41 |

These are retrospective errors through January 12, 2026. Remote sensing,
prospective validation, broader crops and independent acceptance remain open.

### Published crop progress · YEL-INTEL-035

Select **Crop progress by stage** in the corn panel. Choose a state and a
known-through date to see the percentages published in six historical USDA
NASS Crop Progress bulletins. Each of the 18 reporting states has 14
observations across two seasons. The national aggregate is excluded.

| Bulletin | Corn stages |
| --- | --- |
| [2024-05-20](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/j3861x137/1v53mk964/prog2024.pdf) | Planted (p. 1), Emerged (p. 2) |
| [2024-07-29](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/9019tt44t/dr270n16x/prog3024.pdf) | Silking (p. 1), Dough (p. 1) |
| [2024-09-16](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/v405v338p/ms35w333v/prog3724.pdf) | Dented (p. 1), Mature (p. 1), Harvested (p. 2) |
| [2025-05-19](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/np1957469/3f464260s/prog2025.pdf) | Planted (p. 1), Emerged (p. 2) |
| [2025-07-28](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/tm70pt55s/qr46sz627/prog3025.pdf) | Silking (p. 1), Dough (p. 1) |
| [2025-09-15](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/w37658447/9g550h40j/prog3725.pdf) | Dented (p. 1), Mature (p. 1), Harvested (p. 2) |

The report omits bulletins released after the report date. The interactive
cutoff includes the selected publication day. Weekly change uses the prior
week in the same table, even if the archive skips several months. Prior-year
values follow the comparison week in that bulletin. The five-year window is
2019–2023 for 2024 reports and 2020–2024 for 2025. Both differences are
percentage points. A dash in these USDA tables denotes zero. Uncovered states
have no stage estimate. Stages overlap and cannot be added. These are
selected historical weeks. They provide no current-season feed, yield
forecast, satellite measurements or modeled phenology.

### 2025 yield validation by stage · YEL-INTEL-035

Select **2025 yield validation by stage** in the USDA corn panel. No file is needed. This is a retrospective experiment with one held-out season. Choose a date to see what was public. Each stage appears on its 2025 bulletin date. Observations and scores appear only when the January 12, 2026 annual summary is eligible.

For each of 18 reporting states and seven stages, subtract the five-year average printed in the same bulletin from the reported percentage. Compare this gap with the corresponding 2024 stage gap for each other state, 52 weeks earlier. The distance is the absolute difference in percentage points. The nine nearest states and any ties at the ninth distance form the sample. Fewer than nine eligible peers with a reported training yield withholds the estimate. **Inspect 2024 peers** shows the input values and original bulletins.

Training uses only 2024 yields from the January 10, 2025 summary. Exclude the evaluated state. Use the sample median, and interpolate P10 and P90 at positions 0.1 and 0.9 times the sample size less one, counting from zero. This interval describes the training sample. It has no calibrated prediction probability. Compare against the median of all eligible other states. Neither estimator uses the 2026 edition's revisions to earlier years.

Measure error in bushels per harvested acre as estimated less observed. Calculate mean absolute error (MAE), root mean square error (RMSE) and inclusive interval coverage across states with outcomes. All seven stages reuse the same 18 outcomes. Treat them as seven comparisons within one season. For planting, the 18-state MAE was 23.000 against a baseline of 21.833. None of the seven stage comparisons improved on baseline MAE. This evidence does not support a live yield forecast.

## Private analysis files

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
