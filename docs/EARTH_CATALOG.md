# Collection and historical image search

YEL-ATLAS-037, YEL-ATLAS-056 and YEL-ATLAS-068 use Image catalog. Supply collection, platform (Sentinel-1, Sentinel-2, Aerial or Other), variable, acquired date, resolutionM, access terms, doi or null and cloudPct or null. Radar uses null cloud percentage. Use granule or archive reference as id. Query the resulting metadata by location, date, access, sensor, collection or resolution. The header identifies the edition. This is a local catalog. Retrieval, image display and verified archive coverage remain outstanding.

## Input

Under Macro open Leading indicators and activity. Use a local JSON file with permitted true, source (mode below), product, edition, method, unit and rows. Each row requires a stable id, region, release date, vintage (first known date) and citation. Use YYYY-MM-DD dates. Use one consistent edition and unit. The latest eligible release per ID wins, then the latest vintage, including the selected day. Use distinct IDs for separate observations. The filter searches calculated results. The reader is limited to 5 MB and 20,000 rows. No imagery or external API requests. All listed features are partial. Review product terms, coverage, assumptions and method independently.

## Reproduce

Run `node tests/test_earth_catalog.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_earth_catalog.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/earth-catalog.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
