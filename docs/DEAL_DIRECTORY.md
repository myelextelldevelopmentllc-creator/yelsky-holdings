# Transaction directory

YEL-DEALS-007, 009, 010, 011, 015 and 016. In Models open an operating company and choose Three-statement model. The transaction sample is independent of that issuer. Only use authorized private material. The file stays in memory until reset or view replacement.

Load a JSON array of full versions (5 MB, 2,000 maximum). Each has id, version, replaces (null first, then previous version), type, issuer ID in issuer, name, currency, status (Announced, Authorized, Priced, Completed or Withdrawn), event, filed, known, source and parties (up to 30 objects with id, name, role, source). Use ISO calendar dates in publication order. Supply distinct knowledge dates for successive versions. The latest known version wins. Event means the reported milestone, including withdrawal. Use unscaled amounts and null for undisclosed numbers.

* Acquisition requires target, financialDate, basis, ev and ebitda. Completed comparable ratios require positive EBITDA and a common currency and financial basis for the median. Verify comparability and adjustments independently.
* IPO and Secondary require primary and selling share counts and price. Gross proceeds isolate new issuance from selling holders, before fees.
* Buyback requires authorized, spent and shares. Use cumulative execution figures per program. Average cost uses reported spend only.

Search filters the sample before ranking. Each completed deal contributes EV, total offer gross or executed spend split equally among the identified parties within each role. Never add across roles. Ranks are per role and currency, with ties. A missing amount withholds that participant's aggregate credit. Incomplete participant lists bias these figures. This is a sample convention, with no claims of industry rank or actual compensation.

## Reproduce

Run `node tests/test_deal_directory.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_deal_directory.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/deal-directory.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
