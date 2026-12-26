# Agency response validation

YEL-CORE-009, YEL-CORE-010, YEL-CORE-011, YEL-CORE-017, YEL-UI-027, YEL-MACRO-012 and YEL-INTEL-028.

## Scope and controls

The scheduled collector and the separate operator-only diagnostic have different contracts. Both keep fixed hosts, parameters, credentials, response budgets and one attempt per operation. Neither enables access, registers a key, alters a published artifact or adds a provider. The collector rejects duplicate JSON members before building observations. It records a generic schema failure on malformed or ambiguous replies. The response body, credentials and provider-supplied error text stay out of the receipt.

| Path | Accepted evidence | Meaning |
| --- | --- | --- |
| Python EIA monthly collector | At most eight input rows, US and RES codes with consistent optional labels, a single period per matching row, cents per kilowatthour, finite positive prices and a completed observation month | Up to six dated national residential observations. Empty cells have no price. |
| Operator EIA diagnostic | Same subject, price units and bounded window. Current month can be inspected by the diagnostic | Any publication goes through the stricter completed-month policy. |
| Python WTO indicators | One unambiguous ITS_MTV_AX catalog entry | Only metadata. No world trade observation or publication entitlement. |
| Operator WTO query | One 2023 world ITS_MTV_AX sample, positive numeric value, no conflicting descriptor aliases | Diagnostic sample status only. |

See [EIA API documentation](https://www.eia.gov/opendata/documentation.php) for the monthly retail sales fields and [WTO API portal](https://apiportal.wto.org/) for the time series and query builder. The direct routes remain separate from public tables and the World Bank series. The [December 25 provider run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51833052759) left EIA HTTP 403 and WTO HTTP 400 unresolved. These status codes alone cannot determine a credential problem.

## Original source check

The December 22, 2026 [EIA Electric Power Monthly Table 5.3](https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03) lists October residential power at 18.64 US cents per kWh. Commercial is 14.06 and the combined average is 14.29. The source schedules its next release for January 25, 2027. The regression reconstructs an API envelope around eight published monthly residential cells and compares the six returned values with the May–October release. This verifies selection and sorting, without implying an authenticated request.

Run `python3 -m unittest discover -s scripts/audits -v` for the collector and `node --test services/agency/test.mjs` for the separate Worker on its reviewed revision. Both use isolated response controls. Direct access still requires a successful, authorized, quota-bounded check of the respective operation.
