# Historical aggregate air traffic

YEL-ATLAS-034, YEL-ATLAS-078 and YEL-ATLAS-079 use Air routes, unit miles, by origin, destination and carrier. Supply flights, cargoFlights (subset), seats, asm (available seat miles) and rpm (revenue passenger miles). Passenger load divides RPM by positive ASM. Unique served destinations and flight-share HHI are calculated across all supplied carriers per origin and month. Partial samples can bias concentration.

YEL-ATLAS-080 uses Air operations, unit flights, per airport and carrier. Provide scheduled, cancelled, diverted, late and mutually exclusive weather, carrierDelay and other late counts. Document the late threshold in basis. YEL-ATLAS-035 uses Visitors, unit visits, per region and origin, with visits, overnight visits in overnight and nights. Average stay excludes day visits.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Each row has month (completed YYYY-MM), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_air_activity.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_air_activity.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/air-activity.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
