# Regional power intervals

YEL-ATLAS-072, YEL-ATLAS-073 and YEL-ATLAS-074. Use the existing Atlas regional release table and Through date. This adds no map layers. Private authorized historical aggregates only. No network, dispatch, licensing change or market access.

Supply one JSON object up to 5 MB with mode, market, location, source, basis, unit, minutes (5, 10, 15, 30 or 60), start, exclusive end and rows. Use UTC YYYY-MM-DDTHH:mmZ aligned boundaries. Supply at, version, citation, published and known per row. Publication and knowledge dates use YYYY-MM-DD. Up to 10,000 completed intervals and 20,000 input rows. Most recently published eligible revision wins per interval, breaking ties by knowledge day. Same-day ambiguity is rejected. Use null for missing numbers.

* Storage uses unit MW. Use positive interval-average chargeMW and dischargeMW, availableMW and snapshot energyMWh. Net export equals discharge less charge. Multiply by interval hours for energy. Stored energy is never summed.
* Exchange uses unit MW. Set location to the origin and to to the destination. Repeat from and to per row with signed scheduledMW and physicalMW. Positive means flow to the destination. Use a single reporting basis without mirrored pairs. Deviation equals physical less scheduled.
* Reserves uses a single product in the header and each row, price in currency per MW per hour (example USD/MW-h), awardedMW and requiredMW. Report award less requirement without inferring activation or reliability. Energy prices are separate.

Window energy totals require every interval and component. Validate regional definitions, DST conversion, publication revisions, telemetry coverage and rights independently.

## Reproduce

Run `node tests/test_grid_intervals.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_grid_intervals.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/grid-intervals.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
