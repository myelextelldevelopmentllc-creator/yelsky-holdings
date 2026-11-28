# Final acquisition batches 6 and 7 / uploaded API document reconciliation
Owner approved PDF corrections; main baseline 493b223948c98dfa072a149645239fade3e2e350. 47/47 original PDF credentials and 74/74 additional sources already represented; all weather/energy/index families and Landsat/PatentsView accounted for. Preserve all 520 original feature rows byte-for-byte; enrich explicit mappings, add four source rows (CoinMarketCap, USDA NASS bulk, USDA FAS Open Data, USDA ERS ARMS), correct SAM.gov key; 223 source and access rows, 57 distinct data credentials. No new permanent feature IDs until explicit approval of the additional backlog. AI technology correction: Local model candidates: Qwen and Llama (specific checkpoint license, local hardware, benchmark and model-card review required; no blanket open-source claim). FAISS is an optional local vector-index backend alongside pgvector; benchmark recall, latency, persistence and deletion; no data sent externally. MLflow self-hosted candidate for experiment, model and evaluation lineage; no hosted paid service, telemetry, secret/payload logging or training on restricted data. Ollama, FinBERT, sentence-transformers, LangGraph/PydanticAI remain candidates. Map to YEL-BRAIN-003, 021, 024–029 and existing evaluation requirements; no new runtime claim.
## Evidence
Presence run 46101096414 job 140843478286: 44/57 data references present (42/55 old, plus CMC and SAM); 13 absent: DALOOPA_API_KEY, DEFILLAMA_PRO_API_KEY, ELECTRICITY_MAPS_API_TOKEN, ENTSOE_API_TOKEN, OPENAI_API_KEY, OPENCORPORATES_API_TOKEN, OPENSANCTIONS_API_KEY, OPENSKY_CLIENT_ID, OPENSKY_CLIENT_SECRET, OPEN_METEO_API_KEY, PJM_API_KEY, USDA_NASS_API_KEY, USPTO_ODP_API_KEY. Cloudflare token and account ID present; GH_TOKEN supplied via github.token in refresh-site, not a repository secret. No secret values logged. Prior FRED/openFDA and Twelve Data evidence incorporated; all other earlier provider audit evidence preserved.
Run 46101395631 (Batch 6 then USDA last). Each probe one GET, no retries, no redirects, 512 KiB ceiling, no payload retained, no trade/account operations. Job success means script ran, not that endpoint passed.
| Provider | Job | Result |
|---|---|---|
| CoinMarketCap | 140844412626 | HTTP 200 key/info, Basic limit shape; zero API credits, no market-data requests |
| CoinGecko | 140844412634 | ValueError; ping response not validated |
| Tiingo | 140844412774 | Schema mismatch; auth not confirmed |
| SAM.gov | 140844413071 | HTTP 200 bounded public opportunity search |
| OpenFEC | 140844412571 | HTTP 422; query contract unresolved |
| USAspending | 140844412912 | HTTP 200 award type reference metadata |
| ClinicalTrials | 140844412701 | HTTP 200 one study, limited fields |
| FEMA | 140844412759 | HTTP 200 one disaster declaration summary |
| EPA | 140844412616 | HTTP 200 documentation HTML, not facility API |
| USDA NASS bulk | 140844461001 | HTTP 301, no redirect followed or archive downloaded |
| USDA ERS ARMS | 140844461047 | Schema mismatch, no data/auth claim |
USDA FAS documented shared key, not live tested; NASS key absent, no keyed probe. DefiLlama, OSHA, OFAC public documentation reviewed, no live runner call. No commercial market-data calls, no paid tier or overage. GitHub Actions runtime is separate from provider charges; existing runner entitlement assumed, no paid upgrades authorized. No production deployment.
## Provider capability and missing-feature audit (documented families, not full endpoint certification)
- CoinMarketCap: https://coinmarketcap.com/api/documentation/ and https://coinmarketcap.com/api/pricing/ ; listings, quotes, asset metadata, exchange metrics, global capitalization, historical data and DEX token/pool families where Basic entitled. /v1/key/info is zero-credit per https://coinmarketcap.com/api/documentation/pro-api-reference/tools ; Basic limit shape not a license grant. No paid endpoints, x402, resale, or unsupported history; verify agreement, attribution and retention. CoinGecko: https://www.coingecko.com/en/api/pricing and https://docs.coingecko.com/ ; Demo market/DEX families, asset IDs, exchange volume, pool liquidity and OHLC where allowed; 100/min and 10,000/month advertised, proposed internal cap 30/min and 5000/month; no commercial use or WebSocket assumption. DefiLlama: https://api-docs.defillama.com/ and https://defillama.com/terms ; free TVL, stablecoin, fees/revenue and DEX volume families as entitled, no Pro, deprecated yield routes excluded; personal/noncommercial only, explicit consent for commercial exploitation; use local public-chain aggregates where independently permitted. CMC internal cap proposed 15/min and 7500 credits/month; account-level cost/entitlement checks required.
- SAM.gov: https://open.gsa.gov/api/get-opportunities-public-api/ ; opportunity types, NAICS, status, deadlines, amendment and agency metadata; public role limits, no entity-private/write access. USAspending: https://api.usaspending.gov/docs/endpoints ; prime/subawards, grants/contracts, obligations/outlays, recipient legal entities, geography, agency, federal accounts, disaster spending; preserve award modification history, not revenue. Separate opportunity vs awarded obligation. Proposed 10 requests/day SAM until role quota confirmed.
- FDA: https://open.fda.gov/apis/ ; drugs, devices, food, recalls, labels, adverse events, approvals and enforcement; adverse reports not causality, counts not risk rate; no patient identifiers. ClinicalTrials: https://clinicaltrials.gov/data-api/about-api ; phase, status, sponsor, milestones, interventions, results and registration history; no recruitment contact harvesting or clinical advice. Distinguish trial milestone vs regulatory approval.
- FEC: https://api.open.fec.gov/developers/ ; election, committee, aggregate finance, filings and independent expenditure; no individual donor targeting or solicitation; respect statutory data-use restrictions. EPA ECHO: https://echo.epa.gov/tools/web-services ; facility registry, inspections, violations and enforcement by program, permitted facility/company joins, not proof of liability. OSHA: https://www.osha.gov/data ; inspections, citations, aggregate injury/illness, industry denominators; no individual injury records. FEMA: https://www.fema.gov/about/openfema/api ; declarations, geographic scope, aggregate assistance and public program spending; no survivor identifiers or damage inference without evidence. OFAC: https://ofac.treasury.gov/sanctions-list-service ; SDN/non-SDN lists, deltas, legal authorities, aliases; human review, no name-only sanctions conclusions.
- USDA last: https://www.nass.usda.gov/Quick_Stats/ and https://www.nass.usda.gov/datasets/ ; keyless compressed archives and report JSON, not equivalent latency to keyed API; do not download without local disk/egress bounds. FAS https://apps.fas.usda.gov/opendatawebv2/ ; ESR weekly sales, GATS monthly annual trade, PSD balances/forecasts, shared gateway. ERS https://www.ers.usda.gov/developer/data-apis/arms-data-api ; survey aggregates, income, balance sheet, expenses and farm types; survey errors and suppressed cells. FAOSTAT, UN Comtrade, World Bank Pink Sheet and public report releases as complementary sources, no invented data. USDA FoodData Central (https://fdc.nal.usda.gov/api-guide/) uses same gateway but nutrition scope is outside current financial priorities; AMS Market News separate authentication to investigate, no extra registration or paid call assumed.
## Cross-provider opportunities and proposals (temporary IDs)
All proposals below are pending distinct owner approval; extend existing permanent IDs where possible. New means separate requirement candidate, not canonical count. Exact data scope and rights gate all.
| Temporary ID | Classification / target | Capability |
|---|---|---|
| B6-001 | Extend DIGITAL-001 | Crypto asset identity, contract/network mapping and quote reconciliation between CMC/CoinGecko |
| B6-002 | New DIGITAL | Exchange market quality, venue concentration and reported vs adjusted volume |
| B6-003 | New DIGITAL | DEX pool explorer, pool reserves/liquidity, price/volume and pool-specific OHLC |
| B6-004 | Extend DIGITAL-003 | Chain/protocol TVL and category concentration; avoid double counting |
| B6-005 | Extend DIGITAL-002 | Stablecoin peg deviation, aggregate supply by chain and currency |
| B6-006 | Extend DIGITAL-004 | Fees vs protocol revenue definitions and trailing period consistency |
| B6-007 | Extend DIGITAL-005 | Market-cap dominance, concentration indices, cross-provider discrepancies |
| B6-008 | New DIGITAL | Token supply, circulating vs diluted valuation and documented unlock risk |
| B6-009 | New DIGITAL | Digital asset historical data quality and depeg/liquidity stress scenarios |
| B6-010 | Extend INTEL-016/EQUITY-025 | Award/recipient identity and contract modification timeline |
| B6-011 | New INTEL | Public procurement opportunity and amendment/deadline monitor |
| B6-012 | New EXPOSURE | Government contract customer concentration, obligation vs revenue bridge |
| B6-013 | Extend INTEL-042 | Federal grants and award funding across agencies |
| B6-014 | New MACRO | Federal spending accounts and agency allocation dashboard |
| B6-015 | Extend INTEL-018 | Committee-level political finance and filing revision monitoring |
| B6-016 | Extend INTEL-022 | FDA recall classification, product and company entity linking |
| B6-017 | Extend INTEL-024 | Drug approval/label events and trial-to-approval evidence links |
| B6-018 | Extend INTEL-023 | Trial sponsor pipeline, phase/milestone and reported outcome timeline |
| B6-019 | New INTEL | Aggregate drug/device adverse-event signal explorer; no causal claim |
| B6-020 | Extend INTEL-020 | Facility compliance history, enforcement and dated program coverage |
| B6-021 | Extend INTEL-021 | OSHA inspection/citation industry trend with denominator and lag |
| B6-022 | Extend INTEL-029 | Disaster declaration and aggregate assistance timeline |
| B6-023 | New EXPOSURE | Disaster-to-public-facility and regional industry exposure scenarios |
| B6-024 | Extend MACRO-023/EQUITY-034 | OFAC entity/legal-authority deltas and human-reviewed match provenance |
| B7-001 | Extend INTEL-027/035 | Crop acreage, yield and production, satellite proxy validation |
| B7-002 | Extend INTEL-027 | Livestock, dairy and stocks; geography and units |
| B7-003 | Extend MACRO-033 | Farm/commodity price series with reference-vs-market distinction |
| B7-004 | New MACRO | USDA PSD crop balance sheets, stocks-to-use and forecast revision tracker |
| B7-005 | New MACRO | Weekly export-sales outstanding commitments and shipment divergence |
| B7-006 | Extend MACRO-012/043 | GATS commodity trade and import dependency |
| B7-007 | Extend INTEL-027/MACRO-070 | ARMS farm income, cost, leverage, land values with survey uncertainty |
| B7-008 | New EXPOSURE | Agricultural input-cost, weather and commodity sensitivity scenarios |
| B7-009 | Extend CORE-012 | USDA data release calendar, revision history and suppressed-cell flags |
Cross-provider joins: SAM opportunity to USAspending award only with supported identifiers; award recipient to SEC/GLEIF; FDA/ClinicalTrials sponsor to issuer; EPA/OSHA facility to verified company; FEMA aggregate geography to weather/industry; USDA PSD/GATS/Comtrade and prices with weather and farm balance sheet; CMC/CG identifier and quote comparison, no use of restricted data to evade license. Each join needs source, timestamp, confidence, units, missingness and human review where relevant.
## PDF coverage and validation
Original 47 credential names and 74 named additional sources preserved; local AI candidates added explicitly, 12 index families named in GLOBAL_MONITORING_PLAN.md with corrected feature-specific mappings. 37 explicit mapping corrections plus SAM module-wide key references; all source rows and old evidence retained except corrected SAM shared-key designation. No full app CI or data pipeline implementation claimed. Next: resolve CG/Tiingo response contract and FEC 422, NASS canonical redirect and ERS response schema with bounded no-secret diagnostics; verify FAS, OSHA, OFAC, DefiLlama only within authorized scope. Full connector development after approval; use synthetic fixtures until permitted.


## Final Batch 6/7 owner-approved reconciliation
All 33 proposals approved. Eight new permanent requirements, 25 extensions; 528 total feature and coverage rows, 223 source/access rows, 57 distinct data references. Four originally proposed standalone items consolidated into existing risk, quality and exposure requirements (B6-009, B6-012, B6-023, B7-008). No original feature rows changed. See [approved scope and evidence](FINAL_ACQUISITION_APPROVED.md) and [mapping](FINAL_ACQUISITION_APPROVED_MAP.csv). No production activation or paid access.
