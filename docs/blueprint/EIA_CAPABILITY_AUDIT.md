# EIA provider capability audit — initial family inventory
Owner reported EIA_API_KEY saved in GitHub. Verification workflow is separate and initially pending. Baseline 421 features, 178 sources, 54 credential/contact references; EIA and EIA Hourly Electric Grid Monitor already exist. No new permanent feature IDs or credentials assigned by this PR.

## Official documentation reviewed 2026-11-26
- API documentation: https://www.eia.gov/opendata/documentation.php
- Route browser: https://www.eia.gov/opendata/browser/
- Bulk catalog: https://www.eia.gov/opendata/bulk-downloads.php
- Legacy bulk format documentation: https://www.eia.gov/opendata/v1/bulkfiles.php
- Keyless manifest: https://www.eia.gov/opendata/bulk/manifest.txt
- Terms: https://www.eia.gov/opendata/terms-of-service.php
- Copyright/reuse: https://www.eia.gov/about/copyrights_reuse.php
- Throttling: https://www.eia.gov/opendata/faqs.php

EIA-produced government information is generally public domain; attribute EIA and publication date; third-party materials and trademarks have separate restrictions. Distinguish original data from Yelsky calculations. Do not imply endorsement. API terms and dataset rights apply. No paid subscriptions. JSON data responses limited to 5,000 rows; deterministic sorting and pagination required. FAQ guidance is approximately under 9,000/hour sustained and below 5/second burst under ideal conditions, not guaranteed. Proposed initial cap 1 request/second and 120/hour; stop/back off on denial or throttling. Exact endpoint-specific constraints remain unverified.

## Audit coverage
[EIA family inventory](EIA_CAPABILITY_INVENTORY.csv) covers 15 documented API/data families, including outlook editions, densified biomass and legacy CO2. Root catalog sample is not a complete endpoint audit; recursively enumerate route metadata, facets, fields, frequencies, source survey and version under explicit request budget. Record each leaf, owner approval, mapping, coverage, rights and fixture before activation. Do not infer all dataset entitlements from a single price sample.

## Bulk ingestion plan
Check manifest at bounded cadence; record source last_updated/modified, license, archive URL and hash; only download changed allowlisted HTTPS ZIPs with size/time limits. Treat line-delimited JSON and series/category records separately. Validate archive paths and expansion ratio, stream, stage then atomically publish validated normalized data. Keep original revisions and forecast edition/vintage metadata, missing values, units and release timestamps. Store large archives outside Git, no cloud charges without approval. Keyless bulk access does not imply every API route has a bulk equivalent. Preserve older archive editions and deprecated series without claiming freshness. Use API v2 for targeted updates; no v1 API dependency. Do not download archives in credential check.

## Proposed extensions and gaps — subsequently approved
All 12 proposals were subsequently approved and merged in PR #36; see [approved capabilities](EIA_APPROVED_CAPABILITIES.md) for permanent IDs. Candidate related IDs only.
| Proposal | Related existing IDs (YEL- prefix) | Acceptance idea |
|---|---|---|
| Energy price spreads and refining margin proxies | MACRO-033; INTEL-028 | WTI/Brent spreads, retail fuel margins and illustrative crack spreads; matched units and dates; no executable futures quotes. |
| Energy inventory and seasonal deviation dashboard | MACRO-034 | Oil and gas storage against historical seasonal bands, days of supply only with consistent denominators. |
| Regional household energy affordability | MACRO-005; INTEL-028 | Retail electricity/gas/fuel prices, household expenditures and income-linked burden when independent income sources support it. |
| Energy forecast revision and accuracy tracker | MACRO-022; CORE-008; CORE-012 | Preserve STEO/AEO/IEO release editions; compare matching target periods, cases and eventual actuals with error metrics. |
| Energy scenario comparison laboratory | EXPOSURE-030; MACRO-022 | Compare publisher-defined baseline and alternatives, link disclosed company sensitivities; scenario not certainty. |
| Renewable deployment and capacity trends | ATLAS-046; ATLAS-047 | Installed capacity, generation, capacity factor where comparable, technology and geographic breakdowns. |
| Coal and biomass industry intelligence | INTEL-028 | Production, sales, prices, aggregate labor productivity and fuel substitution trends. |
| Petroleum import composition and energy trade concentration | MACRO-043; MACRO-044; ATLAS-020 | Country and grade shares, concentration measures, documented denominator and unknowns. |
| Nuclear generation and historical aggregate outage trends | INTEL-028; ATLAS-047 | Aggregate US/region capacity and historical outage trends, no facility vulnerability or live operational targeting. |
| Energy efficiency and intensity dashboard | MACRO-016; MACRO-025 | Energy per GDP, per capita and by sector; harmonize units, price basis and dates. |
| Energy data release and revision calendar | MACRO-035; CORE-012 | Publisher release schedule and version history; actual vs forecast separate; never invent consensus. |
| Energy demand nowcast validation | MACRO-045; ATLAS-045 | Weather-adjusted aggregate load and fuel trends tested out of sample versus official activity; no causal or trading claims. |

## Release gates
Read-only smoke test uses one route catalog query, one historical WTI row and one public manifest request, no secrets logged, no redirects, no archive download, no deployment. Key configured and sample access are not all-route entitlement. Run separate leaf-level tests and bulk fixture checks before production. Data and outputs require provenance, rights, unit checks, revisions, coverage and legacy parity. No actual integration in this PR.

## Revised verification gate
Root catalog and canonical keyless manifest must pass, plus at least one bounded actual data-series sample: WTI via documented v2/seriesid/PET.RWTC.D or Colorado residential retail electricity price via v2/electricity/retail-sales/data. Each endpoint reports independently; a successful alternative does not validate a failed endpoint. 40-second request timeout, no redirects, one-second spacing, no unbounded retries. Previous WTI timeout remains recorded in PR #36. This is not a full endpoint audit or production integration.

## Third smoke-check result and diagnostic hold
[Run 45926570342](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45926570342): catalog passed (14 top-level routes); WTI seriesid and independent Colorado residential electricity price each returned TimeoutError after configured 40-second request timeout; canonical keyless manifest passed (29 archive records). Data-series gate failed; overall workflow failed. No explicit authentication rejection or throttling response received. Root access is not proof of data-series entitlement. Cause is unconfirmed (provider processing, runner connectivity or network restrictions possible). Stop repetitive automated retries. Retain failed evidence and draft status. Do not weaken the actual data-series gate. Next diagnostic: one bounded request from the owner's independent local network using the existing key and the same documented seriesid route, reporting only HTTP status, elapsed time, and whether a finite observation exists; do not paste credentials or response payloads. If successful locally, investigate runner-specific connectivity; if it also times out, contact EIA using the official Open Data contact channels with redacted endpoint, UTC timestamps and error type. Bulk archive validation can proceed independently under the approved bulk ingestion contract, but manifest success is not archive-content validation. No archives downloaded or production integrations enabled.
Official troubleshooting: https://www.eia.gov/opendata/faqs.php ; https://www.eia.gov/opendata/documentation.php .

## Owner browser verification — 2026-11-26 EST
Owner supplied a successful JSON response for `GET /v2/seriesid/PET.RWTC.D?length=1&api_key=[REDACTED]` from an independent browser. Response API version 2.1.14, total 10,286 observations, daily frequency, series RWTC, period 2026-11-03, value 99.64 USD/barrel. This is owner-supplied sample evidence, not an independently executed runner test or a freshness claim. No credential value, URL containing an actual key, or full response stored. Previous GitHub Actions run 45926570342 timed out for both data endpoints while root catalog and manifest passed. The browser request omitted date and sort parameters; runner and request-shape effects are not yet isolated. One bounded follow-up workflow uses the same minimal WTI query (`length=1` and key), retains the independent electricity sample and the strict data-series gate; no repetitive retries or deployment. If it still times out, retain runner failure and investigate provider/network behavior before enabling API ingestion. Bulk manifest access verified separately; archive content not yet tested.

## Runner WTI sample success — November 26, 2026 EST
[Run 45933593412](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45933593412) at commit 66d00be65ee86206604fafe9b189e55cc67fa485: root catalog passed (14 routes); minimal WTI seriesid sample returned one valid finite observation; electricity retail sample timed out; actual data-series gate passed. Canonical keyless manifest returned HTTP 406 after addition of explicit Accept: application/json to all requests. Earlier manifest runs passed with 29 records without this explicit header. Header-specific negotiation is a plausible cause, not proven. Follow-up retains API Accept: application/json and restores the earlier header behavior for manifest only; manifest and actual data-series gates remain mandatory. Overall previous run failed. WTI runner access now demonstrated, electricity access, individual archive contents, other routes, production ingestion and series rights remain unverified. No secret values or raw response payloads stored.
