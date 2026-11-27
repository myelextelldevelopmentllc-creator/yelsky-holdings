# BEA initial capability inventory and EIA public electricity fallback

## EIA electricity
The strict direct and seriesid API checks both timed out in run 45934167699 (PR #37). Keep that failure and the original passing EIA workflow unchanged; no repeated requests. Official EIA Table 5.6.A is a separate keyless published source: https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=table_5_06_a . Independently inspected November 26, 2026: September 2026 Colorado residential average 17.88 cents/kWh; released November 24, preliminary. A separate smoke check validates the report identity, dates, sector headings, Colorado row and units; no claim of API success. Full history requires keyless Electricity bulk archives or EIA-861M published files (https://www.eia.gov/electricity/data/eia861m/), separate parser validation and vintage reconciliation. EIA rights and attribution gates continue. Existing IDs MACRO-051 and INTEL-028; no new feature ID. No automatic fallback in production yet.

## BEA
Owner reports BEA_API_KEY configured. Existing BEA and BEA Input-Output Accounts records retained. Two bounded requests to official API, GetDatasetList and NIPA T10101 annual 2024 real GDP percent change; validate data identity, date, finite value and units. BEA echoes UserID in response metadata: never log raw payload, URL, or error body. Catalog plus real observation required. No new secrets or paid calls.
Official documentation https://apps.bea.gov/API/docs/ ; https://apps.bea.gov/API/swagger/index.htm ; https://www.bea.gov/open-data . BEA materials generally public domain unless otherwise stated: https://www.bea.gov/help/faq/147 ; attribution guidance https://www.bea.gov/index.php/help/faq/600 . Dataset-specific restrictions, vintages and third-party rights still reviewed before publication.

Initial documented families, subject to live catalog reconciliation and complete table/parameter inventory:
| Dataset | Coverage | Existing related requirements |
|---|---|---|
| NIPA | GDP, income, spending, profits, investment, price indexes | MACRO-004/005/011/036 |
| NIUnderlyingDetail | Detailed consumption and investment components | MACRO-004/005/038 |
| FixedAssets | Capital stocks, depreciation, investment | MACRO-016/030 |
| GDPbyIndustry | Value added, gross output, intermediate inputs, KLEMS | MACRO-016/038/045 |
| UnderlyingGDPbyIndustry | More detailed industry accounts | MACRO-038/045 |
| InputOutput | Make/use, direct and total requirements | EXPOSURE-026/027 |
| Regional | State/county GDP, income, jobs, price parities | MACRO-004/006/046/051 |
| ITA | International transactions | MACRO-012/018 |
| IIP | International investment position | MACRO-014/018 |
| MNE | Direct investment and multinational activity | MACRO-014; EXPOSURE-009 |
| IntlServTrade | Services trade by type and partner | MACRO-012/042/044 |
| IntlServSTA | Services supplied through affiliates | MACRO-012/014; EXPOSURE-009 |
| APIDatasetMetaData | Metadata and discovery | CORE provider audit |
Public supplemental data families (satellite accounts, digital economy, tourism, outdoor recreation, health, household production, integrated macro accounts) separately assess exact access and scope; do not assume API availability. Candidate extensions for owner review: PCE inflation components, profit/income decomposition, capital stock and depreciation, regional real purchasing power, detailed industry growth contribution, input-output shock simulation, multinational affiliate exposure, international services specialization, revision analytics, satellite-account industry dashboards. No new IDs assigned; owner approval and full deduplication required. Preserve all 424 features and 184 sources. No production implementation or deployment. 

## Observed runner results — November 26, 2026 EST
[Run 45934513790](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45934513790): keyless EIA published-table job passed, validating Colorado residential September 2026 price 17.88 cents/kWh, release November 24, 2026. Direct electricity API remains unverified. BEA catalog and NIPA requests both returned HTTP 503; credential validity remains unverified. This is not proof of invalid key or provider-wide outage. Avoid immediate repeated retries. Overall workflow failed; no gate bypass or production ingestion.

## Successful main-branch verification — November 26, 2026 EST
[Run 45934899614](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45934899614) completed successfully on commit fca5833664cefdec557257057bb31845b45167a7 at 2026-11-27T03:34:03Z. BEA catalog returned 13 dataset names: APIDatasetMetaData, FixedAssets, GDPbyIndustry, IIP, ITA, InputOutput, IntlServSTA, IntlServTrade, MNE, NIPA, NIUnderlyingDetail, Regional, UnderlyingGDPbyIndustry. NIPA T10101 annual 2024 real GDP growth observation passed series, period, numeric and unit validation. Previous HTTP 503 remains historical evidence; current sample access passed. EIA published Table 5.6.A also passed (Colorado residential September 2026, 17.88 cents/kWh, release November 24, 2026); direct electricity API remains unverified. No key values, raw responses, actual GDP numerical value (not logged), or production deployment. Catalog success does not establish access to every dataset or table. Detailed BEA capability audit and owner approval of any extensions remain pending.

## BEA approved scope
22 approved capabilities: 8 new permanent IDs, 14 existing-ID extensions; 432 total features, 205 source records and 54 credential/contact references. [Implementation specifications](BEA_APPROVED_CAPABILITIES.md) and [approved map](BEA_APPROVED_PROPOSAL_MAP.csv). 13 catalog names and one NIPA sample passed; metadata discovery stopped on HTTP 503; leaf verification and runtime pending. No new keys, paid access or deployment.
