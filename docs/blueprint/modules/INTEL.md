# News and alternative intelligence

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-INTEL-001 | Headline aggregation | Partial / repo evidence; untested |
| YEL-INTEL-002 | Company news | Partial / repo evidence; untested |
| YEL-INTEL-003 | Press releases | Planned / unverified |
| YEL-INTEL-004 | 8-K alerts | Partial / repo evidence; untested |
| YEL-INTEL-005 | Earnings tracker | Partial / repo evidence; untested |
| YEL-INTEL-006 | Filing monitor | Partial / repo evidence; untested |
| YEL-INTEL-007 | Sentiment | Planned / unverified |
| YEL-INTEL-008 | Catalysts | Partial / repo evidence; untested |
| YEL-INTEL-009 | Warning signals | Planned / unverified |
| YEL-INTEL-010 | Management changes | Planned / unverified |
| YEL-INTEL-011 | Layoffs | Planned / unverified |
| YEL-INTEL-012 | Bankruptcy | Planned / unverified |
| YEL-INTEL-013 | Regulatory developments | Planned / unverified |
| YEL-INTEL-014 | Legal proceedings | Planned / unverified |
| YEL-INTEL-015 | Filing comparisons | Planned / unverified |
| YEL-INTEL-016 | Government contracts | Planned / unverified |
| YEL-INTEL-017 | Lobbying | Planned / unverified |
| YEL-INTEL-018 | Political contributions | Planned / unverified |
| YEL-INTEL-019 | Patents | Planned / unverified |
| YEL-INTEL-020 | Environmental violations | Planned / unverified |
| YEL-INTEL-021 | Workplace violations | Planned / unverified |
| YEL-INTEL-022 | Product recalls | Planned / unverified |
| YEL-INTEL-023 | Clinical trials | Planned / unverified |
| YEL-INTEL-024 | Drug approvals | Planned / unverified |
| YEL-INTEL-025 | Construction permits | Planned / unverified |
| YEL-INTEL-026 | Bank health | Planned / unverified |
| YEL-INTEL-027 | Agriculture | Planned / unverified |
| YEL-INTEL-028 | Energy | Planned / unverified |
| YEL-INTEL-029 | Natural disasters | Planned / unverified |
| YEL-INTEL-030 | Web attention | Planned / unverified |
| YEL-INTEL-031 | Global news trends | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-INTEL-028 | Electricity demand monitor | Existing ID — expanded scope, status unchanged |
| YEL-INTEL-022 | Automotive recall monitor | Existing ID — expanded scope, status unchanged |
| YEL-INTEL-029 | Natural disaster event monitor | Existing ID — expanded scope, status unchanged |
| YEL-INTEL-028 | European electricity monitor | Existing ID — expanded scope, status unchanged |
| YEL-INTEL-019 | International patent discovery | Existing ID — expanded scope, status unchanged |
| YEL-INTEL-032 | Patent technology classification | New — planned / unverified |
| YEL-INTEL-033 | Scientific innovation graph | New — planned / unverified |
| YEL-INTEL-034 | Research collaboration mapping | New — planned / unverified |
| YEL-INTEL-014 | Legal event timeline | Existing ID — expanded scope, status unchanged |

## NASA expansion — approved scope; implementation pending

- YEL-INTEL-027 — Global crop health monitor (expanded scope): Use verified crop masks and growing-season comparisons; aggregate to regions; label missing cloud-covered observations, coverage and crop-type uncertainty.
- YEL-INTEL-035 — Agricultural yield estimation models (new ID): Train on dated official yields, validate held-out regions and seasons with error and intervals; separate forecast from observed yields; no data leakage.
- YEL-INTEL-036 — NASA technology project database (new ID): Ingest public project IDs, dates, technology taxonomy, status and disclosed organizations with evidence; no inference of revenue or awards from participation.
- YEL-INTEL-019 — NASA patent and commercialization tracker (expanded scope): Separate patents, software and documented spinoffs; dedup patent families; licensing status and actual adoption only when sourced; no assumed rights to practice patent.
- YEL-INTEL-037 — Emerging aerospace technology screener (new ID): Rank disclosed technology themes and evidenced issuer associations by configurable research criteria, not forecast returns; exclude unsupported linkages and missing evidence.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## Additional NASA approvals
- YEL-INTEL-038: new public space biotechnology study intelligence; exclude controlled human data and identifiable participants.
- YEL-INTEL-037: linked space industry dashboard, evidence-backed issuer associations, project milestones, patents and contracts.

See [NASA capability extensions](../NASA_CAPABILITY_EXTENSIONS.md) for full acceptance criteria and licensing gates.

## EIA approved scope
- INTEL-028: aggregate coal and biomass industry research; historical aggregate nuclear generation and outage trends.
See [EIA approved capabilities](../EIA_APPROVED_CAPABILITIES.md) for permanent IDs, acceptance criteria, licensing and bulk ingestion gates.

## BEA approved specifications
- YEL-MACRO-059 — Special-sector satellite accounts library (New permanent ID): Comparable sector value added/jobs/output; historical digital/tourism/arts/marine/space/small business labels; outdoor recreation and health coverage; no double counting with GDP. No summing overlapping sector GDP; label experimental or discontinued accounts.
See [BEA approved capabilities](../BEA_APPROVED_CAPABILITIES.md); no runtime or entitlement claims.

## Companies House owner-approved scope
- YEL-INTEL-039 — Corporate Compliance Monitor (New).
- YEL-INTEL-012 — Corporate Insolvency Explorer (Extend).
- YEL-INTEL-009 — Corporate Registration Risk Indicators (Extend).
- YEL-INTEL-010 — Director appointments and resignations (Extend).
- YEL-INTEL-006 — Real-time filing alerts (Extend).
- YEL-INTEL-012 — Real-time insolvency alerts (Extend).
- YEL-INTEL-010 — Real-time director alerts (Extend).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## EDINET owner-approved scope
- YEL-INTEL-006 — Disclosure Withdrawal and Lifecycle Monitor (Extend).
- YEL-INTEL-006 — Japanese corporate filing alerts (Extend).
See [approved map](../EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Six requests verified, document containers only; English format, detailed form-code coverage, rights and runtime remain gated.

## Open DART owner-approved scope
- YEL-INTEL-012 — Creditor-bank administration (Extend).
- YEL-INTEL-009 — Suspension and dissolution alerts (Extend).
- YEL-INTEL-006 — Korean filing library and alerts (Extend).
- YEL-INTEL-013 — Fair Trade Commission disclosures (Extend).
See [approved map](../OPEN_DART_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Eight sample requests passed; full endpoint, bulk, data rights and runtime remain gated.

## Free API batch 1 owner-approved scope
- YEL-INTEL-021 — Workplace Safety and Industry Risk Indicators (BLS, Extend).
- YEL-INTEL-040 — SPS and TBT Regulatory Notification Alerts (WTO, New).
- YEL-INTEL-041 — International Quantitative Trade Restrictions Monitor (WTO, New).
- YEL-INTEL-027 — Agricultural Commodity Intelligence Dashboard (USDA, Extend).
- YEL-INTEL-035 — Crop Yield and Production Monitor (USDA, Extend).
- YEL-INTEL-027 — Livestock and Dairy Production Monitor (USDA, Extend).
- YEL-INTEL-027 — Grain Inventory Intelligence (USDA, Extend).
- YEL-INTEL-035 — Crop Planting and Harvest Progress (USDA, Extend).
- YEL-INTEL-027 — Farm Economics Intelligence (USDA, Extend).
- YEL-INTEL-029 — Snowfall and Extreme Weather Observation Analysis (NOAA, Extend).
- YEL-INTEL-033 — Global Scientific Research Intelligence (OpenAlex, Extend).
- YEL-INTEL-033 — Research Institution Intelligence (OpenAlex, Extend).
- YEL-INTEL-033 — Scientific Citation Network (OpenAlex, Extend).
- YEL-INTEL-033 — Emerging Technology Research Monitor (OpenAlex, Extend).
- YEL-INTEL-042 — Research Funding and Grant Intelligence (OpenAlex, New).
- YEL-INTEL-034 — Research Collaboration Graph (OpenAlex, Extend).
- YEL-INTEL-033 — Open Access Research Discovery (OpenAlex, Extend).
- YEL-INTEL-033 — Journal and Publisher Intelligence (OpenAlex, Extend).
- YEL-INTEL-033 — Technology Topic Growth Analysis (OpenAlex, Extend).
- YEL-INTEL-033 — Academic Research Impact Indicators (OpenAlex, Extend).
See [approved map](../FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_1_CAPABILITY_AUDIT.md) for source-specific rights and test limits. Six providers passed bounded verification; USDA missing, deferred until last. No paid access, production activation or quota enforcement claim.

## Free API batch 2 owner-approved scope
- Related: YEL-INTEL-029 ↔ YEL-ATLAS-044 — Burned Area and Fire Recovery Monitor.
- YEL-INTEL-035 — Crop Type and Crop Phenology Intelligence (Copernicus, Extend, P2).
- Related: YEL-INTEL-027 ↔ YEL-ATLAS-049 — Grassland and Land Management Monitor.
- Related: YEL-INTEL-029 ↔ YEL-ATLAS-060 — Weather Extremes and Return-Period Research.
- Related: YEL-INTEL-029 ↔ YEL-ATLAS-048 — GloFAS Flood Probability Monitor.
- YEL-INTEL-043 — Patent Prosecution and Application Status Monitor (USPTO, New, P2). Access deferred.
- Related: YEL-INTEL-019, YEL-INTEL-019 ↔ YEL-EQUITY-027 — Patent Assignment and Ownership History. Access deferred.
- YEL-INTEL-019 — Patent Family and Continuity Intelligence (USPTO, Extend, P2). Access deferred.
- YEL-INTEL-019 — Patent Term Adjustment and Expiration Research (USPTO, Extend, P2). Access deferred.
- YEL-INTEL-014 — Patent Office Action and Administrative Proceeding Monitor (USPTO, Extend, P2). Access deferred.
- YEL-INTEL-033 — Disambiguated Patent Citation and Innovation Networks (PatentsView / USPTO ODP, Extend, P2). Access deferred.

See [approved map](../FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_2_CAPABILITY_AUDIT.md) for source rights and bounded evidence. Free-only; no paid fallback or production activation; all dataset rights and runtime gates retained.

## Free API batch 3 owner-approved scope
- YEL-INTEL-019 — Worldwide Patent Bibliographic Search (EPO OPS, Extend, P2).
- Related: YEL-INTEL-019 ↔ YEL-CORE-005 — Patent Application and Priority Number Normalization.
- YEL-INTEL-019 — International Patent Family Explorer (EPO OPS, Extend, P2).
- YEL-INTEL-043 — Patent Legal Event Timeline (EPO OPS, Extend, P2).
- YEL-INTEL-043 — Patent Application Status Comparison (EPO OPS, Extend, P2).
- YEL-INTEL-033 — Patent Citation Graph (EPO OPS, Extend, P2).
- YEL-INTEL-032 — CPC and IPC Technology Classification Explorer (EPO OPS, Extend, P2).
- YEL-INTEL-032 — Patent Filing Trend and Technology Momentum Monitor (EPO OPS, Extend, P2).
- YEL-INTEL-044 — Patent Jurisdiction and Geographic Protection Map (EPO OPS, New, P2).
- YEL-INTEL-019 — Patent Abstract and Claims Research (EPO OPS, Extend, P2).
- Related: YEL-INTEL-019 ↔ YEL-CORE-009 — Patent Document Availability and Provenance Monitor.
- Related: YEL-INTEL-019 ↔ YEL-CORE-008 — Patent Publication and Priority Lag Analysis.
- YEL-INTEL-014 — Corporate Litigation Docket Explorer (CourtListener, Extend, P2).
- YEL-INTEL-014 — Court and Jurisdiction Directory (CourtListener, Extend, P2).
- YEL-INTEL-014 — Public Docket Entry Timeline (CourtListener, Extend, P2).
- YEL-INTEL-014 — Case Law Opinion Search and Research (CourtListener, Extend, P2).
- YEL-INTEL-045 — Legal Citation Graph and Precedent Explorer (CourtListener, New, P2).
- Related: YEL-INTEL-014 ↔ YEL-CORE-010 — Legal Citation Verification Guardrail.
- YEL-INTEL-012 — Corporate Bankruptcy Proceedings Monitor (CourtListener, Extend, P2).
- YEL-INTEL-014 — Antitrust and Competition Litigation Monitor (CourtListener, Extend, P2).
- Related: YEL-INTEL-019 ↔ YEL-EQUITY-028 — Patent and Intellectual Property Litigation Monitor.
- YEL-INTEL-013 — Securities Litigation and Regulatory Enforcement Cases (CourtListener, Extend, P2).
- YEL-INTEL-014 — Litigation Procedural Stage and Outcome Monitor (CourtListener, Extend, P2).
- YEL-INTEL-014 — Public RECAP Document Availability Index (CourtListener, Extend, P2).
- YEL-INTEL-008 — Oral Argument and Decision Calendar (CourtListener, Extend, P2).
- Related: YEL-INTEL-008 ↔ YEL-EXPOSURE-015 — Corporate Legal Catalyst and Risk Signals.

See [approved map](../FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_3_CAPABILITY_AUDIT.md) for provider-specific evidence and rights. No paid access or production activation; PJM raw and derived data internal-only; ENTSO-E and PJM deferred; exact dataset rights and runtime enforcement gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-011 — YEL-ATLAS-076 — Global fisheries effort and gear-mix intelligence (New); Aggregate apparent effort hours by jurisdiction, gear, flag and period; distinguish modeled effort from catches and revenue. Candidate sources: Global Fishing Watch; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-013 — YEL-INTEL-046 — Fisheries management and authorization statistics (New); Compare published aggregate authorization and management statistics by region and gear; no inference of unlawful activity. Candidate sources: Global Fishing Watch; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-017 — YEL-ATLAS-077 — Marine protected-area fishing pressure indicators (New); Historical coarse-area pressure statistics with legal zone version and model uncertainty; not proof of violation. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-028 — YEL-ATLAS-080 — Airline punctuality, cancellation and disruption trends (New); Aggregate published delays, cancellations, diversions and cause categories by carrier/airport and month; avoid individual flight tracing. Candidate sources: BTS; FAA Operations and Performance Data. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-045 — YEL-INTEL-047 — Fisheries and aquaculture production statistics (New); Compare capture/aquaculture output by species, country and year; distinguish live weight and processed weight. Candidate sources: FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-046 — YEL-INTEL-048 — Commercial seafood landings and value analytics (New); Compare public aggregate landed weight, ex-vessel value and implied unit prices; preserve confidentiality suppression. Candidate sources: NOAA Fisheries Commercial Landings. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-008 — YEL-INTEL-008 — Market price gaps and corporate-event attribution (Extend); Align public event time, prior session close and eligible price observations; distinguish market moves from splits and missing data. Candidate sources: Alpha Vantage; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpha Vantage, Financial Modeling Prep.
- B5-020 — YEL-TERMINAL-059 — Earnings surprise and estimate-revision intelligence (New); Compare reported and consensus EPS/revenue on same basis and timestamp; track revisions and dispersion only when licensed; flag estimate source gaps. Candidate sources: Alpha Vantage; Finnhub; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpha Vantage, Finnhub, Financial Modeling Prep.
- B5-021 — YEL-TERMINAL-059 — Earnings event calendar confidence and time-of-day (Extend); Record announced vs estimated event, BMO/AMC, timezone, revisions and filing evidence; no implied exact time. Candidate sources: Alpha Vantage; Finnhub; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpha Vantage, Finnhub, Financial Modeling Prep.
- B5-022 — YEL-TERMINAL-051 — Historical guidance versus realized results (Extend); Extract dated disclosed guidance ranges and units; compare realized results on equivalent basis and vintage. Candidate sources: SEC EDGAR; Finnhub; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Finnhub, Financial Modeling Prep.
- B5-024 — YEL-INTEL-001 — Financial news source rights and event deduplication (Extend); Cluster authorized metadata with timestamps, links and source rights; no storing full licensed text or external AI absent permission. Candidate sources: Finnhub; Alpha Vantage; Tiingo; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Finnhub, Alpha Vantage, Tiingo, Financial Modeling Prep.
- B5-025 — YEL-BRAIN-003 — Earnings transcript access and document evidence controls (Extend); Separate public filing exhibits and licensed transcripts, speakers, event time, quote provenance and permitted processing; no premium retrieval. Candidate sources: Finnhub; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Finnhub, Financial Modeling Prep.
- B5-043 — YEL-CORE-008 — SEC filing acceptance-time and revision history (Extend); Record accepted-at vs reporting dates, amendments and availability lag; retain correction history with explicit point-in-time cutoff. Candidate sources: SEC EDGAR; SEC bulk. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-049 — YEL-DEALS-028 — Public municipal bond disclosure and event monitor (Extend); Use permitted manual public disclosure evidence; distinguish free public site from paid subscriptions, no automated scrape. Candidate sources: EMMA. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): EMMA.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
Explicit SAM.gov separate public key, USAspending reference metadata, ClinicalTrials bounded study, FEMA declaration, FDA sample, FEC 422, EPA documentation-only, OSHA and OFAC keyless catalog candidates. USDA NASS bulk, FAS ESR/GATS/PSD and ERS ARMS separate alternatives; no farm-level personal data or investment/clinical claims from raw events.


## Final Batch 6/7 owner-approved reconciliation
- YEL-INTEL-016 (B6-010): Government award/recipient and modification timeline — Join official award IDs and recipient identifiers; distinguish obligations, outlays, ceiling and reported revenue; preserve amendments. Sources: USAspending; SAM.gov; SEC EDGAR; GLEIF.
- YEL-INTEL-049 (B6-011): Public procurement opportunity and amendment monitor — Track public notices, NAICS, agency, deadlines, status and amendments; no bidding, private entity data or write endpoints. Sources: SAM.gov.
- YEL-INTEL-042 (B6-013): Federal grant and research funding across agencies — Aggregate awards and amendments by agency, recipient, program and period; separate grants/contracts. Sources: USAspending.
- YEL-INTEL-018 (B6-015): Committee-level political finance and filing revisions — Aggregate committee filings, cycle, amendments and independent expenditures; no individual donor targeting or solicitation. Sources: FEC.
- YEL-INTEL-022 (B6-016): FDA recall classification and company links — Map event/product/firm identifiers, recall class, dates and coverage; no unsupported attribution. Sources: FDA; SEC EDGAR.
- YEL-INTEL-024 (B6-017): Drug approval, labels and trial evidence — Link official application, product and trial identifiers where documented; no assumption that a trial implies approval. Sources: FDA; ClinicalTrials.
- YEL-INTEL-023 (B6-018): Clinical trial sponsor pipeline and milestones — Track public phase, recruitment status, sponsor, endpoints and reported outcomes; no personal data or medical advice. Sources: ClinicalTrials.
- YEL-INTEL-050 (B6-019): Aggregate drug and device adverse-event signal explorer — Separate duplicate/revised reports and event types; counts not incidence or causality; no patient identifiers. Sources: FDA.
- YEL-INTEL-020 (B6-020): Facility compliance and enforcement history — Match public facility/company identifiers and program dates; inspections, violations and enforcement distinct; no liability conclusion. Sources: EPA; SEC EDGAR.
- YEL-INTEL-021 (B6-021): Inspection and citation industry trends — Use inspection/citation dates, industry codes and appropriate denominators; no personal injury details. Sources: OSHA; BLS.
- YEL-INTEL-029 (B6-022): Disaster declaration and assistance timeline — Use aggregate geography, program, date and assistance type; no survivor data or inference of damages. Sources: FEMA; USAspending.
- YEL-INTEL-027 (B7-001): Crop acreage, yield and satellite validation — Compare official observed yields and dated satellite proxies with held-out regions and uncertainty; preserve units and suppressed values. Sources: USDA NASS bulk; USDA FAS Open Data; USDA ERS ARMS; NASA MODIS vegetation indices.
- YEL-INTEL-035 (B7-001): Crop acreage, yield and satellite validation — Compare official observed yields and dated satellite proxies with held-out regions and uncertainty; preserve units and suppressed values. Sources: USDA NASS bulk; USDA FAS Open Data; USDA ERS ARMS; NASA MODIS vegetation indices.
- YEL-INTEL-027 (B7-002): Livestock, dairy and inventories — Separate stocks, flows, counts and units, geography and reporting lag. Sources: USDA NASS bulk; USDA FAS Open Data; USDA ERS ARMS.
- YEL-INTEL-027 (B7-007): Farm income, costs, leverage and land values — Use aggregate survey weights, farm type, region, year and uncertainty; distinguish land value from business balance sheet. Sources: USDA ERS ARMS; USDA NASS bulk.
