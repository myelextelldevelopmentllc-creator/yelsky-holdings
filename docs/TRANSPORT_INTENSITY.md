# Estimated transport demand and intensity

YEL-ATLAS-036 and YEL-ATLAS-082 use Transport fuel. Supply transport (Shipping or Aviation), region, fuel, emissions boundary, activity in passenger-km or tonne-km, low, estimate, high (fuel kg), kgCO2ePerKg, factorSource, factorPublished, assumption and interval (reported uncertainty definition). Each fuel estimate multiplied by a dated factor and 1,000, divided by positive activity, gives grams CO₂e per activity unit. The interval propagates only the supplied fuel-demand range. Keep boundaries and activity types separate. Validate the upstream demand model and interval independently.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Each row has month (completed YYYY-MM), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_transport_intensity.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_transport_intensity.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/transport-intensity.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
