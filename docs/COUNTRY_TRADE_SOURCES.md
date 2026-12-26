# US motor vehicle trade by partner

YEL-EXPOSURE-032 · YEL-MACRO-012 · YEL-EXPOSURE-021

In Macro → Trade dependencies, open **Motor vehicles and parts · US trade by partner**. Select a US public date, publication month, product, direction and period. The table opens from the report without a file or account. Select a direction to compare the same period in the eligible releases. The partner filter changes the visible rows and download. It preserves the US denominator. Optional private inputs remain separate.

## Receipt register

US Census Bureau and Bureau of Economic Analysis, *U.S. International Trade in Goods and Services*, Exhibit 18. [BEA reuse terms](https://www.bea.gov/help/faq/145) cover the attributed public data. The implementation preserves the dates and reported values, excluding logos and third-party materials. Reviewed on December 26, 2026. This is a dated series with ten editions. Further editions require another review.

| Report month | Released in Eastern time with offset | Census | BEA | Original |
| --- | --- | --- | --- | --- |
| 2026-01 | 2026-03-12T08:30-04:00 | CB 26-43 | BEA 26-14 | [PDF p. 38](https://www.bea.gov/sites/default/files/2026-03/trad0126.pdf#page=38) |
| 2026-02 | 2026-04-02T08:30-04:00 | CB 26-58 | BEA 26-18 | [PDF p. 37](https://www.bea.gov/sites/default/files/2026-04/trad0226.pdf#page=37) |
| 2026-03 | 2026-05-05T08:30-04:00 | CB 26-72 | BEA 26-23 | [PDF p. 37](https://www.bea.gov/sites/default/files/2026-05/trad0326.pdf#page=37) |
| 2026-04 | 2026-06-09T08:30-04:00 | CB 26-87 | BEA 26-26 | [PDF p. 37](https://www.bea.gov/sites/default/files/2026-06/trad0426.pdf#page=37) |
| 2026-05 | 2026-07-07T08:30-04:00 | CB 26-111 | BEA 26-32 | [PDF p. 36](https://www.bea.gov/sites/default/files/2026-07/trad0526.pdf#page=36) |
| 2026-06 | 2026-08-04T08:30-04:00 | CB 26-125 | BEA 26-37 | [PDF p. 36](https://www.bea.gov/sites/default/files/2026-08/trad0626.pdf#page=36) |
| 2026-07 | 2026-09-03T08:30-04:00 | CB 26-142 | BEA 26-40 | [PDF p. 37](https://www.bea.gov/sites/default/files/2026-09/trad0726.pdf#page=37) |
| 2026-08 | 2026-10-06T08:30-04:00 | CB 26-160 | BEA 26-44 | [PDF p. 36](https://www.bea.gov/sites/default/files/2026-10/trad0826.pdf#page=36) |
| 2026-09 | 2026-11-04T08:30-05:00 | CB 26-178 | BEA 26-47 | [PDF p. 36](https://www.bea.gov/sites/default/files/2026-11/trad0926.pdf#page=36) |
| 2026-10 | 2026-12-08T08:30-05:00 | CB 26-196 | BEA 26-53 | [PDF p. 38](https://www.bea.gov/sites/default/files/2026-12/trad1026.pdf#page=38) |

## Interpretation and checks

- Use the Census basis, unadjusted USD millions. Exports are free alongside ship including re-exports. Imports use customs value. The direction is from the exporting economy to the importing economy. Trade partners represent countries or reporting territories. These flows identify no company, contract or shipment.
- The public day includes the published edition from its release date. Each timestamp includes its UTC offset. This day-level historical view cannot establish intraday knowledge or the date a particular analyst ingested it.
- Each product has the report month and the preceding month. Editions after January also show year to date. Preserve repeated months as separate release observations. For each release retain all 22 named export partners, 14 named import partners, World and Other in each direction. There are 27 distinct named partners.
- The 4,640 source cells include 224 printed **(-)** marks. Each mark represents zero or less than half a million dollars. Its CSV amount and weight remain blank. A missing partner is outside the selected list. No unknown value is assigned a share.
- Share equals 100 × partner value / published US world total for the same release, period, product and direction. The display rounds percentages to three decimals and the CSV preserves calculated precision. For October 2026 the published US import total was 35,257 and the Mexico row was 13,678. The reported 340,182 year-to-date total differs by one from the sum of rounded product figures. Never substitute that sum. Other includes unnamed partners. No HHI is estimated for incomplete coverage.
- The Python producer checks agreed metadata and the SHA-256 digest over release keys, country order, values and labels. A component check allows the four relevant rounded values half a unit each. The national control uses the number of country rows plus the total as its rounding bound. These are consistency tests. They cannot recover suppressed amounts. The nine overlapping releases matched in all 1,440 repeated month cells at this review.
- Both the producer and the client apply the public cutoff. Before enabling the display, the browser checks a private copy of every edition and its ISO3 labels against a SHA-256 digest using Web Crypto. The check detects damaged payloads, including swaps that keep totals intact. It requires a secure context and cannot protect against a replacement of both code and data. If a receipt fails validation the view clears rows, prior links and downloads. The terminal does not contact the agency on a page load. Source links go to the original PDFs on demand.

Use the combined version of research/motor_trade.py, research/report.py and research/global_economy.js. Run python3 -m unittest discover -s tests -p test_motor_trade.py, node --test tests/test_official_trade_edges.cjs tests/test_trade_edges.cjs, and tests/browser_official_trade_edges.py on a loopback report from tests/browser_financials.py --fixture. The latter includes a synthetic SEC harness and authentic published Census cells through the report day. The December 8 edition also needs a December-dated report for its visible UI check. No publication, worldwide coverage, provider credential, future refresh or release approval is implied.
