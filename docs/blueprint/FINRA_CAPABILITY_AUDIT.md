# FINRA public credential capability audit

Reviewed 2026-11-27 ET against [dataset catalog](https://developer.finra.org/catalog), [API documentation](https://developer.finra.org/docs), [public fees](https://developer.finra.org/fees/public), [FAQ](https://developer.finra.org/support), [March 19 2026 terms](https://developer.finra.org/finra-api-terms-service), [equity-specific terms](https://developer.finra.org/specific-terms-equity-data), [fixed-income-specific terms](https://developer.finra.org/specific-terms-fixed-income-data), [July 31 2026 securitized products release](https://developer.finra.org/news/new-datasets-now-available-fixed-income-securitized-products). Baseline 449 features, 214 source/access rows, 55 credential references. Owner reports public credential setup complete; both secrets subject to live verification. FINRA_CLIENT_ID and FINRA_CLIENT_SECRET already registered. No new IDs before approval.

## Public dataset candidates (catalog-name inventory, not live entitlements)
### Equity (8)
- Blocks Summary (ATS)
- Consolidated Short Interest
- Monthly Summary
- OTC Block Summary (non-ATS)
- OTC Daily List
- Reg SHO Daily Short Sale Volume
- Threshold List
- Weekly Summary

### Fixed income (22)
- Agency Pass-Thru TBA Pricing
- Agency CMO Pricing by Deal Vintage
- Agency Debt Market Breadth
- Agency Debt Market Sentiment
- Agency MBS Trading Activity
- Agency Pass-Thru ARM and Hybrid MBS Pricing
- Agency Pass-Thru Specified Pool MBS Pricing
- CBO / CDO / CLO Pricing
- Corporate 144A Debt Market Breadth
- Corporate 144A Debt Market Sentiment
- Corporate and Agency Capped Volume
- Corporate Debt Market Breadth
- Corporate Debt Market Sentiment
- Daily CMBS Pricing by Deal Vintage
- Non-Agency CMO and ABS Pricing by Product
- Non-Agency CMO Pricing by Deal Vintage
- Securitized Product Capped Volume
- Securitized Products Data Errata
- Securitized Products Trading Activity - Non-Agency and CMBS
- Treasury Daily Aggregates
- Treasury Monthly Aggregates
- Weekly CMBS Pricing by Deal Vintage

### FINRA content (1)
- Industry Snapshot: Firm Registration Types (separate content terms check).
Total 31 candidate public datasets. Verify each dataset's credential label, schema, current version, history, filters, methods and terms before implementing. Catalog entries ADF, ORF and TRACE are separately operated feeds, not public Query API datasets. Excluded: Firm 4530 customer complaints; FINRA Rulebook and rulebook notifications (Firm/Organization); restricted registration datasets (Accounting, Altered SSN/DOB, Branch Delta/List, Broker Dealer Firm List, Composite Branch/Individual/Seed, FinPro Tasks, Firm Disclosures/Profile/Registration Status History/Registrations/Renewal, Individual Delta/Fingerprint/Pre-Registration Search/v2/Registration Validation/Details, Registered Individual Search, U4 Form Prefill); TRACE Report Cards (firm compliance data); draft registration notifications and all registration submission mutations; upcoming FIFC Imposter Notifications, FIFC Intelligence and FIFC Notifications (not assumed public or live); any mock dataset excluded from live evidence. Other FINRA websites/downloads and market data licensing programs separate, including historical short-interest/short-volume downloads; no scraping or entitlement bypass.

## Protocol and access
OAuth client_credentials POST https://ews.fip.finra.org/fip/rest/ews/oauth2/access_token?grant_type=client_credentials using Basic base64(client ID:secret); Bearer token only on api.finra.org. Honor returned expiry; no token persistence/logging. Query API GET datasets, metadata, partitions, GET data and read-only POST data where supported; synchronous only initially; asynchronous and file download deferred; no notification/submission calls. Public 10 GB/month hard cap; no paid credentials, overage or automatic upgrades; proposed local guard <=1 GB/month across all project requests, conservative request budget, stop at limits/errors, verify provider remaining quota separately. For probe only max seven calls, each <=1 MiB, five or fewer records per data request, no redirects/retries. Do not confuse short-sale volume with short interest, borrow availability, naked short selling or all-market volume; preserve facility/settlement/report/publication dates and revisions. Reg SHO daily dataset rolling 12 months. Fixed-income aggregates are not executable prices, individual trade feeds or full TRACE history. Preserve capped quantities, product categories, units, vintages and aggregate definitions; don't infer instrument-level valuations. 
## Rights
Individual accounts not for commercial purposes; equity and fixed-income specific terms permit noncommercial personal/professional use and derivative/resultant data with conditions. Redistribution only within those specific terms, including attribution, no incremental charge, end-user noncommercial use and no onward redistribution; compliance efforts needed. No commercial product activation or competing service, no public release, AI export or external distribution until appropriate permissions/terms verified. Public fee does not grant commercial use. Keep personal research isolated; use official download alternatives only under their own terms. Confirm authorized service provider status and secure credential use. No raw data retained in verification. No substantial application coding.
## Sample plan
Token issuance, short-interest metadata, bounded data GET for consolidated short interest, Reg SHO daily, Treasury daily aggregates, corporate debt breadth, read-only POST for agency MBS trading activity. Specific dataset tests only; not blanket entitlement. No user approval of scope expansion yet.

## Verified credential evidence — 2026-11-27
[Run 46003156214, attempt 2](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/46003156214), job 140552773809: seven HTTP 200 responses. OAuth bearer issuance and expiry shape, short-interest metadata object, and nonempty bounded samples of consolidatedShortInterest, regShoDaily, treasuryDailyAggregates, corporateMarketBreadth and agencyMbsTradingActivity passed. Attempt 1 failed before network access because one or both secrets were missing. Both credential names now authenticated; no records or tokens persisted. Remaining datasets, complete schemas, quota metering, commercial rights and production runtime unverified. No owner feature approval recorded yet.

## FINRA owner-approved scope and evidence
Owner approved all 33 FINRA capabilities on 2026-11-27 ET: seven new permanent IDs and 26 extensions; 456 features, 214 source/access records, 55 distinct credential/contact references (counts subject to final registry validation). [Approved specifications](FINRA_APPROVED_CAPABILITIES.md) and [proposal map](FINRA_APPROVED_PROPOSAL_MAP.csv). Run 46003156214 attempt 2, job 140552773809: seven HTTP 200; OAuth, metadata and five bounded public datasets passed. Both existing FINRA credential references reused. Noncommercial authorized research only; no paid fallback or upgrade; proposed 1 GB/month project budget below 10 GB provider cap, runtime metering pending. Commercial/public distribution and competing product activation blocked pending rights review. No substantial application coding or deployment.
