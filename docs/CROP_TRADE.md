# Agricultural balance and export releases

YEL-MACRO-073 and YEL-MACRO-074. Open Macro → Economy and select the USDA balance or sales for wheat, corn or soybeans in release analysis. Selected historical WASDE and FAS reports open directly with dated source links. These editions do not provide continuous or live coverage. For other coverage, you can open one authorized aggregate JSON object under Use a private research file. No API access or retention. Use analysis, commodity, area, unit, definition, adjustment and up to 10,000 rows (5 MB). Use a single set of definitions, origin, reporting convention and quantity units. Missing numbers must be null.

Each row has source, vintage ID, issued publication date, known date, seasonStart and seasonEnd. Use YYYY-MM-DD and the actual inclusive marketing year, including for forecasts. Supply full comparable replacements. The cutoff excludes unavailable releases. Among eligible versions, newest publication wins. Duplicate publication days and ambiguous revisions are rejected. Earlier evidence identifies the first supplied eligible version, which may omit an earlier publication.

## Release history

Choose Release history to inspect all editions available by Known through. The table compares each publication to the preceding eligible edition for that same marketing year or export week. Blank comparisons display a dash. The history preserves delayed availability and missing values. Latest observations returns to the summary, where the export reconciliation identifies the exact prior-week edition used. Switching between these views resets the row search.

## Crop balance

Set analysis to Crop balance and useBasis to Domestic or Domestic plus exports. Supply status (Forecast, Estimate, Reported or Final), opening, production, imports, domestic, exports and ending. Stocks to use is 100 times ending stocks divided by positive use. A missing field or nonzero residual (opening plus output and imports less domestic consumption, exports and ending stocks) withholds the ratio. No automatic reconciliation of rounding or losses. Compare ratios in percentage points with the first supplied eligible vintage. Verify the provider's denominator, including world trade treatment.

## Export sales

Set analysis to Export sales and supply destination. Use period for week ending, netSales including cancellations, shipped and outstanding at week end. Match a prior observation exactly seven days earlier in the same marketing year. Unexplained is the change in outstanding commitments less net sales plus shipments. Check amendments, transfers, reporting conventions and rounding before interpretation. No cargo, vessel or delivery inference.

## Reproduce

Run `node tests/test_crop_trade.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_crop_trade.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/crop-trade.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.

## Published control

[USDA WASDE 677, November 10, 2026, page 11](https://esmis.nal.usda.gov/sites/default/release-files/796142/wasde1126.pdf#page=11) reports US wheat in million bushels for 2024/25, 2025/26 and 2026/27. All three reconcile to total use of 1,970, 2,049 and 1,856 respectively. The November 2026/27 projection has 743 ending stocks against 1,856 use. Treat all three rows as available from this bulletin date only. This tests the accounting and date filter. USDA FAS ingestion, licensing and compatibility with PSD definitions require further review.

## Weekly controls

The [March 5](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%202-26-26.pdf#page=4) and [March 12](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%203-5-26.pdf#page=4) 2026 USDA FAS transaction tables show current marketing year wheat for all destinations. The week ending February 26 has 203.1 thousand metric tons of net sales, 348.9 shipped and 4,732.2 outstanding. The week ending March 5 has 455.4, 432 and 4,755.6 respectively. Each appears on its publication date. The supplied February and March sequence contains three repeat observations. These produce zero revision at published precision and do not add to the number of distinct weeks.

## US corn releases

Corn uses September 1 through August 31. The wheat season starts June 1. Selecting a different crop clears the old data, links, search and history selection. Switching analysis between balance and sales keeps the active public crop.

[WASDE 676, October 9](https://esmis.nal.usda.gov/sites/default/release-files/796099/wasde1026.pdf#page=12) and [WASDE 677, November 10](https://esmis.nal.usda.gov/sites/default/release-files/796142/wasde1126.pdf#page=12) of 2026 report three US corn seasons on page 12. All quantities are in million bushels. For 2026/27 the October forecast had 1,849 ending stocks and 16,305 use. The November forecast had 1,758 and 16,255. Stocks divided by use fell from 11.3401% to 10.8151% using the unrounded ratios for the change.

The four FAS releases on [February 20](https://apps.fas.usda.gov/export-sales/Year2026/CAM%202-12-26.pdf), [February 26](https://apps.fas.usda.gov/export-sales/Year2026/CAM%202-19-26.pdf), [March 5](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%202-26-26.pdf) and [March 12](https://apps.fas.usda.gov/export-sales/Year2026/CAM%203-5-26.pdf) of 2026 cover weeks ending February 12 through March 5. The corn archive includes the current week once per release. Sales and shipments use the summary for 2025/26 converted from metric tons to thousand metric tons. Outstanding sales use the current marketing year transaction table. For March 5, FAS reports net sales of 1,503.3. Rounded components would give 1,503.2. The unexplained difference for February 26 remains visible at −0.1.

## Selected US soybean editions

The soybean marketing year starts September 1. [October 9](https://esmis.nal.usda.gov/sites/default/release-files/796099/wasde1026.pdf#page=15), [November 10](https://esmis.nal.usda.gov/sites/default/release-files/796142/wasde1126.pdf#page=15) and [December 10](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=15) 2026 WASDE page 15 reports contain three marketing years each. Only the whole-bean table is used. Domestic use adds crush, seed and USDA’s own residual. The review’s separate balance residual checks whether total supply equals use plus ending stocks.

| 2026/27 forecast in million bushels | October | November | December |
| --- | ---: | ---: | ---: |
| Production | 4,562 | 4,574 | 4,574 |
| Domestic use | 2,892 | 2,894 | 2,874 |
| Exports | 1,695 | 1,720 | 1,740 |
| Total use | 4,587 | 4,614 | 4,614 |
| Ending stocks | 315 | 300 | 300 |

The [December wheat table](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=11) raised projected 2026/27 imports and ending stocks by 5 million bushels. The [December corn table](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=12) lowered exports by 100 million and raised ending stocks by 100 million. Use Release history to compare with November. The default summary measures the change from the earliest eligible edition for that season.

The [March 5 FAS release](https://apps.fas.usda.gov/export-sales/Bell%20Report/Combined%20Bell%20Report%202-26-26.pdf#page=30) and [March 12 FAS release](https://apps.fas.usda.gov/export-Sales/Bell%20Report/Combined%20Bell%20Report%203-5-26.pdf#page=32) cover weeks ending February 26 and March 5, 2026. The current marketing year is 2025/26. Soybeans use commodity 801 and all destinations. In thousand metric tons, outstanding sales declined from 9,880.6 to 9,342.0. The second week's net sales of 456.7 less shipments of 995.3 explain the decline of 538.6 at published precision. These weekly releases do not establish December shipments.
