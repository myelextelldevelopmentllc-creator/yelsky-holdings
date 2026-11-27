# UN Comtrade owner-approved specifications

Owner approved all 36 UN Comtrade capabilities on 2026-11-27 ET: five new permanent IDs and 31 extensions; 461 features, 214 sources/access records, 55 distinct credential/contact references (subject to final registry validation). [Approved specifications](COMTRADE_APPROVED_CAPABILITIES.md) and [proposal map](COMTRADE_APPROVED_PROPOSAL_MAP.csv). Run 46017881854, job 140569590630: five HTTP 200; annual/monthly merchandise, availability and release updates nonempty; annual services empty, content unverified. Existing COMTRADE_API_KEY reused; authenticated-header access verified, key enforcement not independently tested. Free access only, provider 500 calls/day and 100,000 records/request; proposed local 400/day and 10,000/request, runtime metering pending. No paid fallback, premium/trial/bulk/async, external raw redistribution or commercial activation pending rights review. Historical AIS archive only. No substantial application code or deployment.

## Approved capabilities and dispositions
1. Global Commodity Trade Explorer — YEL-MACRO-012 (Extend)
2. Bilateral Trade Balance Monitor — YEL-MACRO-012 (Extend)
3. International Services Trade Dashboard — YEL-MACRO-063 (New)
4. Economic Complexity Indicators — YEL-MACRO-064 (New)
5. Revealed Comparative Advantage Analysis — YEL-MACRO-064 (Extend)
6. Import Dependency Analysis — YEL-MACRO-043 (Extend)
7. Export Concentration Analysis — YEL-MACRO-044 (Extend)
8. Trade Growth and Seasonality — YEL-MACRO-048 (Extend)
9. Global Market Share Analysis — YEL-MACRO-012 (Extend)
10. Trade Data Revision Monitor — YEL-CORE-012 (Extend)
11. Country-to-Country Trade Dependency Graph — YEL-EXPOSURE-032 (New)
12. Commodity Supply Chain Mapping — YEL-EXPOSURE-011 (Extend)
13. Critical Mineral Trade Dependencies — YEL-EXPOSURE-029 (Extend)
14. Semiconductor Trade Intelligence — YEL-EXPOSURE-011 (Extend)
15. Energy Import and Export Dependencies — YEL-MACRO-025 (Extend)
16. Agricultural Trade Intelligence — YEL-EXPOSURE-011 (Extend)
17. Supplier Country Diversification — YEL-EXPOSURE-009 (Extend)
18. Trade Disruption Scenario Modeling — YEL-EXPOSURE-016 (Extend)
19. Tariff Exposure Estimation — YEL-EXPOSURE-028 (Extend)
20. Bilateral Trade Discrepancy Monitor — YEL-MACRO-065 (New)
21. Global Trade Flow Map — YEL-ATLAS-020 (Extend)
22. Commodity Trade Corridors — YEL-ATLAS-025 (Extend)
23. Transport Mode Analysis — YEL-EXPOSURE-013 (Extend)
24. Customs Procedure Intelligence — YEL-ATLAS-020 (Extend)
25. Historical Seaborne Trade Estimates — YEL-ATLAS-028 (Extend)
26. Commodity Quantity and Weight Analysis — YEL-ATLAS-028 (Extend)
27. Commodity Classification Converter — YEL-CORE-021 (New)
28. Historical HS Classification Tracking — YEL-CORE-021 (Extend)
29. Trade Data Availability Monitor — YEL-CORE-010 (Extend)
30. Trade Publication Alerts — YEL-TERMINAL-050 (Extend)
31. Reported versus Estimated Trade Data — YEL-CORE-010 (Extend)
32. Standard Unit Value Analysis — YEL-MACRO-033 (Extend)
33. Trade Data Quality and Outlier Detection — YEL-CORE-010 (Extend)
34. Monthly Bulletin of Statistics Integration — YEL-MACRO-047 (Extend)
35. Detailed Tariff-Line Explorer — YEL-MACRO-012 (Extend)
36. UN Comtrade Metadata and Provenance Engine — YEL-CORE-009 (Extend)

## Evidence and implementation gates
[Run 46017881854](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/46017881854), job 140569590630; all five HTTP 200. No payload retained. Annual services content, tariff-line access, analytical endpoints, classification leaves, exact schemas, archive rights, coverage and production runtime remain unverified. Official [subscriptions](https://uncomtrade.org/docs/subscriptions/), [data-use policy](https://uncomtrade.org/docs/policy-on-comtrade-data-use/), [redistribution](https://uncomtrade.org/docs/re-dissemination-of-data/), [revision availability](https://uncomtrade.org/docs/data-availability/) and [seaborne archive](https://uncomtrade.org/docs/seaborne-trade-estimates-archive/) reviewed. Internal research and analytics subject to terms; attribute Source: UN Comtrade. Distinguish transformed outputs from simple repackaging; external raw exports and commercial use blocked until exact rights determined, no external AI transfer by default. Do not promise complete historical revisions; provider maintains current version only. Preserve classification, quantities, units, reporter, partner, flow, period, coverage, reporting/estimated flags and revisions. Country-level edges are not company-level supply evidence; trade corridors are statistical not actual transport routes; tariff lines are not tariff rates; unit values are not market quotes. Seaborne archive discontinued December 2024, removed from API/UI May 2025; no live claim. Proposed cap requires fail-closed global quota ledger. All acceptance criteria in approved map. No deployment, paid requests or substantial coding.
