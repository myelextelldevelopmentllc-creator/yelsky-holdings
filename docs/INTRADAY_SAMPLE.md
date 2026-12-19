# Historical quote and trade sample

YEL-TERMINAL-056 and YEL-TERMINAL-057. Under Charts, expand Intraday research. Use a private authorized sample for one instrument and venue independent of the daily chart. Nothing is sent to a broker, saved or requested from a provider.

Use a JSON object (8 MB maximum) with instrument, venue, currency, unit (shares), session label, source, eligibility description, start, end and rows (1–25,000). All clocks are UTC ISO timestamps with seconds and Z. Supply a reviewed continuous window up to one day, start inclusive and end exclusive. Split sessions at breaks. The default cutoff uses the report date. Use only completed windows.

Each observation repeats instrument and venue and has id, time, known, type, cancelled (boolean) and sequential integer version starting at one. Corrections are full replacements. The last known version determines eligibility and time. Cancelled observations drop out. Use unique IDs across trades and quotes.

* quote includes bid, ask, bidShares, askShares and unique integer sequence to break timestamp ties. Crossed markets are rejected. Each interval uses its last valid quote. Spread in basis points is 10,000 times ask minus bid divided by midpoint. The mean equally weights observed intervals, including any short final interval.
* trade includes eligible (boolean), price and shares. Classify sale conditions according to the stated rule before import. VWAP is total eligible price times shares divided by total eligible shares across the observed sample. Quote depth never enters volume.

Interval counts reveal gaps. Absence cannot distinguish inactivity from missing data. No interpolation, consolidated market claims, session certification or execution functionality.

## Reproduce

Run `node tests/test_intraday_sample.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_intraday_sample.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/intraday-sample.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
