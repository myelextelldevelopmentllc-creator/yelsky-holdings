# Published commercial flight history

YEL-ATLAS-029 and YEL-ATLAS-031 use Flight archive with unit ft / kt / deg. Supply public commercial registration, aircraftType, carrier, observed UTC minute, altitudeFt, altitudeBasis (Geometric or Barometric), speedKt and trackDeg. Missing numbers require null. No positions, private aircraft, passenger data or live tracks. The publication must be later than the observed day.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Set commercialOnly true. Each row needs id, public true, date (before publication), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_flight_reports.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_flight_reports.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/flight-reports.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
