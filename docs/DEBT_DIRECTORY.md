# Dated debt directory

YEL-DEALS-018, YEL-DEALS-028 and YEL-DEALS-037. Choose Debt search under Models. Use only authorized local material. No network retrieval or persistence. Up to 3,000 records or 5 MB per JSON array. The browser uses the entered wall time as UTC. Timestamps have seconds and a Z suffix. Dates use YYYY-MM-DD.

All entries need id (record identity), instrument (security identity), issuer, source, known, type, version and replaces. Supply full replacements with a later knowledge timestamp and a link to the prior version. Use null for the first link. A reopening has a distinct record ID and retains its instrument ID.

* Bond has currency, seniority, issue, maturity and couponPct (annual percentage or null). One terms record per instrument. Calendar status alone cannot establish whether a bond was called.
* Municipal has category, event and filed UTC. Lag is the difference in UTC calendar dates. No opinion on timeliness or compliance.
* Auction has announced UTC, settlement, boolean reopening and results UTC. Use null before publication and leave all bid fields empty. Supply results in a subsequent full version. Use competitive USD tendered and accepted on the same basis, highYieldPct (auction yield or null) and allocations (primary dealers, direct, indirect in that order or null if incomplete). Competitive cover divides these bids by accepted bids. Official headline ratios can include other categories. Exclude secondary quotes and discount rates.

Review identifiers and licensing before use. This is a private sample without EMMA content, secondary prices or Treasury feed integration.

## Reproduce

Run `node tests/test_debt_directory.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_debt_directory.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/debt-directory.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
