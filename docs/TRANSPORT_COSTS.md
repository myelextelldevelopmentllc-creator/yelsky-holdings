# Carrier economics and freight scenarios

Use a single three-letter currency as unit. YEL-TERMINAL-055 Airline costs uses carrier, scope, asm (available seat miles), rpm (revenue passenger miles), passenger revenue in passenger, total operating revenue in revenue, operating cost in cost, fuel and labor. Yield uses RPM. RASM and CASM use ASM. Missing components withhold the residual. Supply full currency amounts.

YEL-MACRO-071 Freight rates uses route, routeClass, container (TEU or FEU), pricing (Spot or Contract) and rate. A percentage requires the same series and positive prior month. YEL-EXPOSURE-035 Mode shift uses route, fromMode and toMode (Sea, Rail, Road or Air), total tonnes, fromPct, toPct, requestPct of the source volume, target freeTonnes and costs per tonne fromCost and toCost. Shifted tonnes are capped at available capacity. The cost change excludes fixed costs and secondary effects.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Each row has month (completed YYYY-MM), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_transport_costs.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_transport_costs.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/transport-costs.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
