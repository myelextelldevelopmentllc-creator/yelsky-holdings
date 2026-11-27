# FINRA owner-approved specifications

Owner approved all 33 FINRA capabilities on 2026-11-27 ET: seven new permanent IDs and 26 extensions; 456 features, 214 source/access records, 55 distinct credential/contact references (counts subject to final registry validation). [Approved specifications](FINRA_APPROVED_CAPABILITIES.md) and [proposal map](FINRA_APPROVED_PROPOSAL_MAP.csv). Run 46003156214 attempt 2, job 140552773809: seven HTTP 200; OAuth, metadata and five bounded public datasets passed. Both existing FINRA credential references reused. Noncommercial authorized research only; no paid fallback or upgrade; proposed 1 GB/month project budget below 10 GB provider cap, runtime metering pending. Commercial/public distribution and competing product activation blocked pending rights review. No substantial application coding or deployment.

## Approved capabilities and dispositions
1. Dark Pool Activity Intelligence — YEL-EQUITY-040 (New)
2. Short Squeeze Risk Analyzer — YEL-QUANT-027 (New)
3. OTC Market Intelligence — YEL-EQUITY-041 (New)
4. Block Trading Intelligence — YEL-EQUITY-042 (New)
5. Fixed Income Market Monitor — YEL-DEALS-035 (New)
6. Securitized Products Intelligence — YEL-DEALS-036 (New)
7. Mortgage-Backed Securities Dashboard — YEL-DEALS-036 (Extend)
8. Structured Credit Intelligence — YEL-DEALS-036 (Extend)
9. Rule 144A Market Intelligence — YEL-DEALS-035 (Extend)
10. Broker-Dealer Industry Monitor — YEL-MACRO-062 (New)
11. Consolidated short-interest history — YEL-EQUITY-008 (Extend)
12. Daily short-sale volume — YEL-EQUITY-009 (Extend)
13. Short-interest change alerts — YEL-EQUITY-008 (Extend)
14. Days-to-cover analysis — YEL-QUANT-027 (Extend)
15. Regulation SHO threshold monitoring — YEL-EQUITY-010 (Extend)
16. OTC corporate actions and ticker changes — YEL-CORE-013 (Extend)
17. ATS and non-ATS trading concentration — YEL-EQUITY-040 (Extend)
18. Corporate debt market breadth — YEL-DEALS-035 (Extend)
19. Corporate debt market sentiment — YEL-DEALS-035 (Extend)
20. Agency debt market breadth and sentiment — YEL-DEALS-035 (Extend)
21. Treasury daily and monthly trading aggregates — YEL-DEALS-027 (Extend)
22. Treasury dealer-to-customer trading analysis — YEL-DEALS-027 (Extend)
23. Corporate and agency capped trading volume — YEL-DEALS-035 (Extend)
24. Agency TBA pricing — YEL-DEALS-036 (Extend)
25. Agency mortgage pool pricing — YEL-DEALS-036 (Extend)
26. Adjustable-rate and hybrid MBS pricing — YEL-DEALS-036 (Extend)
27. Agency and non-agency CMO pricing by vintage — YEL-DEALS-036 (Extend)
28. Commercial mortgage-backed securities pricing — YEL-DEALS-036 (Extend)
29. Asset-backed securities pricing — YEL-DEALS-036 (Extend)
30. CBO, CDO and CLO pricing — YEL-DEALS-036 (Extend)
31. Securitized product trading activity — YEL-DEALS-036 (Extend)
32. Securitized product credit-quality segmentation — YEL-DEALS-036 (Extend)
33. Securitized product volume and data corrections — YEL-DEALS-036 (Extend)

## Evidence and constraints
[Successful run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/46003156214), attempt 2, job 140552773809: OAuth token issuance, short-interest metadata and bounded nonempty samples of consolidatedShortInterest, regShoDaily, treasuryDailyAggregates, corporateMarketBreadth and agencyMbsTradingActivity. No raw records or tokens persisted. Only five sampled data endpoints; other candidate datasets, individual schemas, history, actual quota metering and full rights unverified. [Public fees](https://developer.finra.org/fees/public), [FAQ](https://developer.finra.org/support), [API terms](https://developer.finra.org/finra-api-terms-service), [equity terms](https://developer.finra.org/specific-terms-equity-data), [fixed-income terms](https://developer.finra.org/specific-terms-fixed-income-data). Restrict to authorized noncommercial research; data and derivative rights gated per dataset and use case; no competing service, commercial product, unauthorized redistribution, scraping, external AI or paid upgrades. Runtime controls must fail closed when quota or rights unknown; local 1 GB/month cap is proposed, not enforced yet. Preserve dates, aggregate definitions, suppression, caps, corrections, venue coverage; short volume is not short interest, and squeeze metrics are research indicators, not forecasts. MBS and structured credit are dedicated views in securitized products, 144A a dedicated view in fixed-income monitor. Industry snapshot separate content terms and entitlement pending. See [audit](FINRA_CAPABILITY_AUDIT.md) and proposal map for acceptance criteria. No production code.

## Next-provider acquisition gates
[OpenCorporates official API reference](https://api.opencorporates.com/documentation/API-Reference) and [terms](https://opencorporates.com/terms-of-use-2/): free API is conditional on qualifying open-data/share-alike attribution use or approved public-benefit access. Do not acquire or activate under unverified eligibility; retain deferred credential. [OpenSanctions noncommercial terms](https://www.opensanctions.org/docs/commercial/exemption/) and [bulk guide](https://www.opensanctions.org/docs/bulk/): keyless bulk downloads are available for noncommercial research; hosted free keys require qualifying public-interest use. No paid account, commercial activation or automatic clearance. Use official sanctions lists under applicable terms while rights are unresolved. No new provider scope approved by this FINRA approval.
