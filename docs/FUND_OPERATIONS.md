# Historical fund operations

YEL-TERMINAL-060, YEL-TERMINAL-064 and YEL-TERMINAL-065. Extend the private [fund disclosure](FUND_DISCLOSURES.md) reader in Identity. Maintain all public release flags, date restrictions, cited holdings and accession fields. Use authorized public extracts only. No live assets or confidential positions.

* SEC N-PORT optionally includes flows. Supply scope (Class or Series), basis, from (opening period date or null), comparable boolean, netAssets, shares, subscriptions, redemptions and returnPct. Use unscaled end balances, positive gross cash amounts and total return in percent for this exact window. Use null for missing figures. Use a single series-level shareClass label for series data. Never sum duplicated series balances across classes.
* Net cash subtracts redemptions from subscriptions. Estimated flow subtracts return on opening assets from the change in net assets, assuming end-of-period flows. Only matched latest eligible reports with identical series, class, currency, basis and scope and a comparable closing observation qualify. Mergers, distributions and intraperiod timing can cause large differences. The bridge uses the selected cutoff, including later eligible amendments.
* SEC N-MFP supplies category, assets, wamDays and walDays and the public holdings array or null. Use the reported weighted-average maturity and weighted-average life in days. No maturity reconstruction or current liquidity claim.
* SEC N-CEN supplies structure and providers (up to 100 entries with role, name and source). Use null for holdings. This annual census stays separate from periodic position records.

## Reproduce

Run `node tests/test_fund_operations.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_fund_operations.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/fund-operations.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
