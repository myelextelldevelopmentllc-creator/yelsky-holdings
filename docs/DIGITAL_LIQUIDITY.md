# Protocol, venue and pool evidence

YEL-DIGITAL-003 and YEL-DIGITAL-004 Protocol separates end tvlUSD and liquidUSD from interval feesUSD, revenueUSD and distributedUSD. Supply start, chain, protocol and deduplicated true. No totals across chains. YEL-DIGITAL-006 Venues compares reportedUSD and adjustedUSD per asset, venue and day. Use market Spot and document coverage. Missing adjusted volume withholds daily share and HHI. YEL-DIGITAL-007 Pools uses chain, pool, base, quote, start, baseReserve, quoteReserve, tvlUSD, ohlc array or null and basis Trades for bars. Reserve ratios cannot establish traded price.

## Local input

Use Delayed market activity in the main desk with an authorized local JSON object. Supply permitted true, universe, method, digital (mode), and up to 2,000 rows under 1 MiB. Each row needs a stable id, end, published, known and source. Use YYYY-MM-DD and mark withheld values null. Latest eligible publication and receipt replace earlier observations by ID. Distinct dates require distinct IDs. Use consistent intervals and custody-free public aggregates only. All additions remain partial pending source and independent review. No wallets, quotes, external access or execution.

## Reproduce

Run `node tests/test_digital_liquidity.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_digital_liquidity.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/digital-liquidity.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
