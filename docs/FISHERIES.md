# Fisheries aggregates

YEL-ATLAS-076, YEL-ATLAS-077 and YEL-INTEL-046 Fishing effort uses hours per jurisdiction, zone, zoneVersion, flag and gear. Set coarse true, protected to a boolean, areaKm2, method, low, estimate, high, authority and authorizations or null. Gear share uses the reported subset per zone and flag. Protected-area pressure divides model hours by zone area. Authorization counts are displayed separately. No inference about individual vessels, fishing legality or catch.

YEL-INTEL-047 and YEL-INTEL-048 Seafood uses annual tonnes per country code, species, series (Capture, Aquaculture or Landings) and weight (Live or Processed, Landed for Landings only). Supply suppressed boolean, tonnes and ex-vessel value in value with currency for Landings. Only landings allow a value. Suppression requires null for both quantities. Per-tonne value requires positive landed tonnes.

YEL-EXPOSURE-034 Sourcing uses issuer, region, species, disclosed date, disclosure, regionTonnes, issuerTonnes, production and productionBasis. Shares use the company total for that species. Regional production is separate context.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Seafood uses year instead of month. Otherwise each row has month (completed YYYY-MM), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_fisheries.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_fisheries.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/fisheries.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
