# OpenFIGI capability audit — initial documentation review
Checked 2026-11-26 (ET). Owner reports adding GitHub Actions secret `OPENFIGI_API_KEY`; authentication unverified. Existing provider/credential entries retained; no feature IDs assigned, production activation or paid access authorized. This is a proposal and bounded probe, not a coverage or implementation claim.

Sources: [V3 documentation](https://www.openfigi.com/api/documentation), [OpenAPI schema](https://api.openfigi.com/schema), [overview](https://www.openfigi.com/api/overview), [FAQ](https://www.openfigi.com/about/faq), [terms](https://www.openfigi.com/docs/terms-of-service). Terms dated 2018-11-27. V1/V2 excluded; V3 only. Public API; optional X-OPENFIGI-APIKEY header increases capacity. No paid subscription or overage; key expiry/rotation and account-specific limits remain unverified.

## Documented inventory
| Operation | Scope and response | Proposed existing IDs | Test state |
|---|---|---|---|
| POST /v3/mapping | Ordered batch; candidate FIGIs and nullable metadata, no-match warning or per-job error; 100 authenticated jobs/request, 250 requests/minute; 15,000 results/job | CORE-005/002/003/010 | One bounded authenticated sample passed; see Batch 5 evidence |
| POST /v3/search | Keyword plus filters; cursor pagination; 100/page, 150 pages, 15,000 results, 12 query terms; search/filter each documented 20 requests/minute, conservatively share one budget | CORE-014/002/010 | Pending sample and cursor |
| POST /v3/filter | Structured query, FIGI order, total count and cursor; same search/filter limits | CORE-002/003/004/010 | Pending sample and cursor |
| GET /v3/mapping/values/:key | Eight catalogs: idType, exchCode, micCode, currency, marketSecDes, securityType, securityType2, stateCode; string values; mapping rate budget | CORE-003/005/010/017 | Pending eight samples |
| GET /schema | Machine-readable schema, no key needed for schema probe; drift review | CORE-017/009 | Pending schema shape |
| Web search/export/request new FIGI | Manual only; no automation, uploads or assignment requests; no bulk flat file on portal | Deferred; no new scope | Not probed |

All IDs above are prefixed YEL-. Public unauthenticated mapping is 25 requests/minute and 10 jobs/request; search/filter 5 requests/minute. Use rate-limit headers and Retry-After; 401 stop, 413 reduce batch, 429 stop bounded audit, 5xx fail safely; production retry/backoff separately reviewed. No unbounded discovery or keyless fallback on authentication failure. No real portfolio data, raw responses, headers or identifiers from user records in logs. Probe only public synthetic/documented examples; no bulk export or persistent data.

## Proposed extensions (owner approval before activation)
1. CORE-005: map supported identifier types as permitted, preserve request order, all candidates, provenance and explicit ambiguity; no ticker/name-only joins. FIGI is instrument identity, not issuer identity. Record unmatched and provider errors separately.
2. CORE-001/003/005: store instrument, composite-market and share-class FIGI hierarchy separately; do not collapse cross-listings, ADRs or distinct shares; relate legal entities using independently evidenced CIK/LEI or authoritative registries, not inferred from FIGI alone.
3. CORE-002/003/004: partition discovery by permitted filters and deduplicate on FIGI; capture cap/cursor truncation; opt in to unlisted equities and distinguish unlisted from delisted using independent status evidence; no claim of historical completeness or point-in-time listing status.
4. CORE-014: global keyword search with filters and pagination; show candidate distinctions and coverage.
5. CORE-005/002: multi-asset identifier mapping for equities, fixed income, funds, indices, derivatives and other supported instrument types. Filters include exchange or MIC (mutually exclusive), currency, sector, security type, state, option side, strike, contract size, coupon, expiration and maturity; filter inputs do not imply returned values or price/coupon time series.
6. CORE-009/010/017/018/019 and UI-027: dated catalog snapshots, schema/coverage drift, bounded quota, redacted entitlement status, no paid fallback and separately reviewed source rights.

No new permanent IDs proposed at this initial pass; exact mapping to non-core module requirements and registry changes after owner review. Mapping types include ISIN, CUSIP/CINS, SEDOL, WKN, Common Code, exchange symbols, ticker/base ticker, FIGI variants, options symbols, TRACE, vendor index and legacy identifiers; live catalog may differ. No proprietary identifier redistribution: mapping accepts third-party inputs but does not grant rights to acquire, store or publish them. FIGI identifiers are dedicated to public domain under terms; official site describes open symbology metadata as MIT-licensed; confirm field-level rights, notices, source restrictions, retention, public display/export, commercial and AI/derivative use before publication. No price, statements, news, ownership, issuer LEI/CIK crosswalk, exhaustive historic delisting dates, index membership or investment analytics supplied by these operations. Current metadata snapshots are not historical vintages. No unsupported complete universe claim.

## Acceptance
Separate authenticated sample success from catalog completeness and production readiness. Probe schema, all eight enum catalogs, mapping (known FIGI, ticker, unlisted opt-in), search, filter and cursor; verify authenticated rate-limit header where available. Record only counts/status, not response data or secret. No existing code or registry row changed by this audit; final provider and feature registry updates require review after evidence. Workflow restricted to main/manual dispatch or dedicated audit branch push. Existing tests and application behavior unchanged but full regression suite has not yet been run.

## Batch 5 verification update — 2026-11-27 ET
Batch 5 run 46094182971, job 140821668910: one authenticated v3/mapping request, HTTP 200; public ISIN mapping response, schema and authenticated quota header validated. No payload persisted. Search/filter, all eight enum catalogs, other identifier classes and input/output field rights remain unverified; no production activation. [Run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/46094182971).
