# Country and industry requirements

YEL-EXPOSURE-026 and YEL-EXPOSURE-027 Requirements uses one annual USD million snapshot with year, sectors (unique country-sector IDs), coefficients (suppliers by users) and final demand. The bounded fixed-point solver requires a nonnegative matrix up to 30 sectors with each column sum below one. It iterates x = d + Ax until relative change is at most 1e-10 with a unit floor, up to 1,000 steps. Direct demand is Ad. Indirect is the residual beyond final and direct demand. This is a fixed-coefficient scenario with no uncertainty model.

YEL-MACRO-042 Value added divides domestic and foreign value by their sum for each economy, partner, industry and year. YEL-EXPOSURE-031 Affiliates aggregates sales, jobs, capex, valueAdded, research, exports and imports across distinct affiliate IDs by home, host, industry and year. Missing inputs suppress the column. YEL-EXPOSURE-029 Minerals uses mineral, market, year, producer amounts by area, imports, exports and consumption. HHI covers only supplied producers. Use confidence and evidenced issuer usage or nulls.

## Local input

In Identity open Trade requirements. Supply permitted true, mode, method, unit, edition and up to 2,000 rows. Each needs a stable id, published, known and source. Use ISO dates and distinct IDs for different observations. The latest eligible publication per ID wins, then the latest receipt. The cutoff includes the selected date. All functions are partial local review tools. No live data, legal interpretation or commercial relationship is implied.

## Reproduce

Run `node tests/test_trade_exposure.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_trade_exposure.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/trade-exposure.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.

## Public US mineral reliance

For YEL-EXPOSURE-029, open Identity → Trade requirements → US mineral reliance. [USGS Mineral Commodity Summaries 2026](https://doi.org/10.3133/mcs2026), version 1.3, revised May 27, supplies [Figure 2](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026.pdf#page=15). The table appears from this revision date only. Its 20 selected lines show US net import reliance for 2025 as a percentage of apparent consumption. Supplier names describe the separate 2021–24 period. Search words filter across the product and leading countries. The selection is incomplete and cannot establish market shares, producer concentration or issuer dependencies. The private calculator remains separate and uses supplied flows.
