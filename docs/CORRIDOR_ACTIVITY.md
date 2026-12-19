# Maritime flows and services

- YEL-ATLAS-025 and YEL-ATLAS-028 use Corridors in tonnes per origin, destination and commodity. Supply observed or null, low, estimate, high and method. No reverse-direction netting.
- YEL-ATLAS-026 and YEL-ATLAS-027 use Fleet in vessel-days by region, fleet and commodity. Supply available, operating, covered, minimum storage duration eligibleDays, low, estimate, high and method. Utilization and coverage each divide by available vessel-days. The storage range is a model input requiring independent validation.
- YEL-ATLAS-081 uses Liner in index points by scope (Country, Port or Bilateral), origin and partner (World for the first two). Supply value or null. Only a matching observation from the same month a year earlier gives a point change.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Each row has month (completed YYYY-MM), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_corridor_activity.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_corridor_activity.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/corridor-activity.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
