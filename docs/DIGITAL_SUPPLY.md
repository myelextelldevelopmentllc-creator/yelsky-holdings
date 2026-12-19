# Token supply and market concentration

YEL-DIGITAL-002 Supply uses asset, chain, contract, circulating and kind. Native uses interval start, minted and burned. Bridged rows use null movements and are excluded from the native sum. Verify locked balances separately. YEL-DIGITAL-005 Markets uses asset, wrapped boolean and capUSD. Wrapped records are excluded from the daily HHI of the supplied sample. YEL-DIGITAL-008 Dilution uses asset, circulating, total, maximum and priceUSD. FDV multiplies the stated maximum by the supplied price. Supply scheduled unlock date, units and terms or nulls. No assumptions about future prices or actual vesting.

## Local input

Use Delayed market activity in the main desk with an authorized local JSON object. Supply permitted true, universe, method, digital (mode), and up to 2,000 rows under 1 MiB. Each row needs a stable id, end, published, known and source. Use YYYY-MM-DD and mark withheld values null. Latest eligible publication and receipt replace earlier observations by ID. Distinct dates require distinct IDs. Use consistent intervals and custody-free public aggregates only. All additions remain partial pending source and independent review. No wallets, quotes, external access or execution.

## Reproduce

Run `node tests/test_digital_supply.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_digital_supply.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/digital-supply.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
