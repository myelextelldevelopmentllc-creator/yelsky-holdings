# Aligned grid calculations

YEL-ATLAS-054 Ocean grid compares Observation and Analysis separately. Use °C, value and normal. Each accepted cell contributes its area times its current and baseline temperatures. Divide both sums by accepted area before differencing.

YEL-ATLAS-049 and YEL-ATLAS-063 Land cover uses Urban or Forest as kind and km². Supply classification, season, and per cell matched season, cloudFree true, accuracy, currentPct and baselinePct. Difference the accepted areas under each cover. The minimum input accuracy is displayed. No parcel or construction conclusions.

YEL-ATLAS-057 supplies local region and inclusive date subsetting and aggregation on already aligned cells. Specify region, grid, resolutionM, baseline, start, end, minimumCoverage in percent and rows with region, grid, date, cell, kind, areaKm2 and accepted boolean. Coverage uses submitted area including masked cells. Missing cells outside the extract cannot be detected. Reprojection, raw raster processing, checksums and cancellable jobs remain open.

## Input

Under Macro open Leading indicators and activity. Use a local JSON file with permitted true, source (mode below), product, edition, method, unit and rows. Each row requires a stable id, region, release date, vintage (first known date) and citation. Use YYYY-MM-DD dates. Use one consistent edition and unit. The latest eligible release per ID wins, then the latest vintage, including the selected day. Use distinct IDs for separate observations. The filter searches calculated results. The reader is limited to 5 MB and 20,000 rows. No imagery or external API requests. All listed features are partial. Review product terms, coverage, assumptions and method independently.

## Reproduce

Run `node tests/test_area_anomalies.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_area_anomalies.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/area-anomalies.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
