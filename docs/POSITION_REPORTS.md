# Published position reports

YEL-EQUITY-009, YEL-EQUITY-010 and YEL-EQUITY-011. In Monitor open Delayed market activity and use the existing private aggregate reader. Supply a JSON array with up to 250 records and 1 MiB. Only enter authorized, normalized public data.

All three kinds use stable cell id, source, citation, universe, definition, version, start, end, published and known dates. Dates use YYYY-MM-DD. Set start and end to the observation date. If multiple revisions are known, inspect earlier and latest labels. Do not total revisions. Use null for suppressed figures.

* shortSales uses venue, shortShares excluding exempt activity, exemptShares and totalShares. Supply disjoint categories in one comparable daily universe. Combined percentage includes exempt. Daily flow cannot measure short interest or locate compliance.
* failures uses security, settlement balance in shares (balance) and referenceUSD per share. The product is a reference value. Balances include unsettled prior activity and cannot be summed across dates or attributed to short sales.
* positions uses contract, category, scope (Futures only or Futures and options), long, short, spreading and openInterest. Keep each CFTC report family, unit and category distinct. Directional net excludes separately reported spread contracts. The denominator is the reported contract open interest. Do not infer market prices.

## Reproduce

Run `node tests/test_position_reports.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_position_reports.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/position-reports.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
