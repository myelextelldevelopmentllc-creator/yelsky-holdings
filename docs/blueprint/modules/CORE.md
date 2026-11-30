# Core platform

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-CORE-001 | Universal entity registry | Partial / additive issuer and typed-instrument pilot; global coverage and temporal history remain incomplete |
| YEL-CORE-002 | Global issuer and security discovery | Partial / repo evidence; untested |
| YEL-CORE-003 | Exchange and listing registry | Partial / snapshot history and reviewed lifecycle event pilot; global coverage remains incomplete |
| YEL-CORE-004 | Historical and delisted securities | Partial / explicit event-history pilot; broad delisted universe remains unverified |
| YEL-CORE-005 | Identifier mapping CIK LEI ISIN FIGI | Partial / reviewed identity assignments; global source coverage remains incomplete |
| YEL-CORE-006 | Currency and FX normalization | Partial / offline ledger pilot; provider integration disabled |
| YEL-CORE-007 | IFRS GAAP mapping | Planned / unverified |
| YEL-CORE-008 | Point-in-time data | Partial / repo evidence; untested |
| YEL-CORE-009 | Source provenance and licensing | Partial / repo evidence; untested |
| YEL-CORE-010 | Coverage and quality scoring | Partial / repo evidence; untested |
| YEL-CORE-011 | Ingestion scheduling and retries | Partial / repo evidence; untested |
| YEL-CORE-012 | Data revision history | Partial / repo evidence; untested |
| YEL-CORE-013 | Corporate actions | Partial / reviewed revision ledger; provider ingestion and return adjustment remain unimplemented |
| YEL-CORE-014 | Universal search | Partial / repo evidence; untested |
| YEL-CORE-015 | Developer API | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-CORE-001 | Corporate legal entity resolution | Existing ID — expanded scope, status unchanged |
| YEL-CORE-016 | International corporate registry search | New — planned / unverified |
| YEL-CORE-017 | API entitlement scanner | New — planned / unverified |
| YEL-CORE-018 | Provider request budgeting | New — planned / unverified |
| YEL-CORE-019 | Automatic source fallback | New — planned / unverified |
| YEL-CORE-010 | Provider coverage comparison | Existing ID — expanded scope, status unchanged |
| YEL-CORE-012 | Dataset revision comparison | Existing ID — expanded scope, status unchanged |
| YEL-CORE-009 | Source licensing registry | Existing ID — expanded scope, status unchanged |

## v0.3 provider governance
See [credential registry](../API_CREDENTIAL_REGISTRY.md) and [feature source coverage](../FEATURE_SOURCE_COVERAGE.csv). Existing CORE-009/010/011/017/018/019 cover rights, coverage, refresh, entitlement, quota and fallback; no new duplicate core ID. UI-027 is the operator-facing control center.

## Permanent provider capability audit
YEL-CORE-009/010/017/018/019 and YEL-UI-027 governed by [Provider capability audit policy](../PROVIDER_CAPABILITY_AUDIT.md). Record all relevant permitted endpoints, gaps, proposed IDs, exclusions, quota and rights; approval before feature expansion or activation. No actual secrets in Git.

## Additional NASA approvals
- YEL-CORE-017/018/019 and YEL-UI-027: bounded server-side credential health checks and sensor lifecycle-aware fallback; do not assume entitlement or analytical comparability.

See [NASA capability extensions](../NASA_CAPABILITY_EXTENSIONS.md) for full acceptance criteria and licensing gates.

## EIA approved scope
- Bulk ingestion: keyless canonical manifest, archive-level change detection, bounded storage, stream validation, versioned source observations, atomic promotion and rollback. EIA root catalog passed, WTI timed out, manifest passed; do not infer leaf entitlement.
See [EIA approved capabilities](../EIA_APPROVED_CAPABILITIES.md) for permanent IDs, acceptance criteria, licensing and bulk ingestion gates.

## BEA approved specifications
- YEL-MACRO-036 — Economic release revisions and vintage comparison (Extend existing): Record first release/revisions and real availability time; archive snapshots; no reconstructed point-in-time claim from current API. No lookahead; actual release time separate from retrieval.
See [BEA approved capabilities](../BEA_APPROVED_CAPABILITIES.md); no runtime or entitlement claims.

## OpenFIGI owner-approved scope
- YEL-CORE-020 — Bulk Security Reconciliation (New): CSV/XLSX preview; explicit consent for external identifier submission; preserve row order and all candidates; report outcomes and cap results; no forced merges.
- YEL-CORE-013 — Ticker change continuity (Extend): Compare dated snapshots by FIGI; independently corroborate effective dates; new corporate actions may create new FIGIs.
- YEL-CORE-004 — Historical instrument discovery (Extend): Explicit includeUnlistedEquities; distinguish unlisted from independently verified delisted; retrieval date is not historical effective date.
- YEL-CORE-002 — International security classification (Extend): Version eight enums; supported venue/type/currency filters; retain unknowns; no fabricated MIC/exchange crosswalk.
- YEL-CORE-002 — Preferred stocks and warrants (Extend): Validate taxonomy and samples of each type; distinct classes; issuer links only with independent evidence.
- YEL-CORE-005 — Currency and cryptocurrency identifiers (Extend): Measure coverage; distinguish pairs and tokens; no contract-address crosswalk or prices inferred.
- YEL-CORE-005 — OTC derivative identification (Extend): Probe supported types; do not assume UPI coverage or OTC terms; unsupported state explicit.
- YEL-CORE-010 — Global coverage monitor (Extend): Report dated sample counts, caps and gaps by venue/type; no complete-world-universe claim.
- YEL-CORE-012 — Metadata change detection (Extend): Compare versioned observations and enum/schema hashes; no retroactive dates; retain raw only where rights allow.
See [approved map](../OPENFIGI_APPROVED_PROPOSAL_MAP.csv); live entitlement and runtime pending.

## Companies House owner-approved scope
- YEL-CORE-001 — Historical company names (Extend).
- YEL-CORE-016 — Dissolved company research (Extend).
- YEL-CORE-001 — Legal entity classification (Extend).
- YEL-CORE-002 — Bulk company database (Extend).
- YEL-CORE-007 — Bulk XBRL accounts (Extend).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## EDINET owner-approved scope
- YEL-CORE-007 — International Accounting Taxonomy Monitor (Extend).
- YEL-CORE-002 — Japanese issuer and fund discovery (Extend).
- YEL-CORE-005 — EDINET identifier reconciliation (Extend).
- YEL-CORE-007 — Japanese GAAP and IFRS normalization (Extend).
See [approved map](../EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Six requests verified, document containers only; English format, detailed form-code coverage, rights and runtime remain gated.

## Open DART owner-approved scope
- YEL-CORE-005 — Korean corporate identifier mapping (Extend).
- YEL-CORE-002 — Korean company discovery (Extend).
- YEL-CORE-007 — Korean IFRS/XBRL normalization (Extend).
- YEL-CORE-013 — Capital increases and reductions (Extend).
- YEL-CORE-004 — Foreign listings and delistings (Extend).
- YEL-CORE-007 — Bulk financial statements (Extend).
See [approved map](../OPEN_DART_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Eight sample requests passed; full endpoint, bulk, data rights and runtime remain gated.

## FINRA owner-approved scope
- YEL-CORE-013 — OTC corporate actions and ticker changes (Extend).
See [approved map](../FINRA_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Seven requests passed, five sampled datasets only. Authorized noncommercial research only; no paid fallback or upgrade, proposed 1 GB/month local cap, rights and runtime metering pending.

## UN Comtrade owner-approved scope
- YEL-CORE-012 — Trade Data Revision Monitor (Extend).
- YEL-CORE-021 — Commodity Classification Converter (New).
- YEL-CORE-021 — Historical HS Classification Tracking (Extend).
- YEL-CORE-010 — Trade Data Availability Monitor (Extend).
- YEL-CORE-010 — Reported versus Estimated Trade Data (Extend).
- YEL-CORE-010 — Trade Data Quality and Outlier Detection (Extend).
- YEL-CORE-009 — UN Comtrade Metadata and Provenance Engine (Extend).
See [approved map](../COMTRADE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Five HTTP 200; four nonempty samples, annual services empty. Country-level evidence only; free access with attribution, no raw external redistribution, no paid fallback or upgrade; runtime quota enforcement and remaining data/rights pending.

## Free API batch 1 owner-approved scope
- YEL-CORE-021 — HTS and Schedule B Classification Intelligence (USITC DataWeb, Extend).
See [approved map](../FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_1_CAPABILITY_AUDIT.md) for source-specific rights and test limits. Six providers passed bounded verification; USDA missing, deferred until last. No paid access, production activation or quota enforcement claim.

## Free API batch 2 owner-approved scope
- YEL-CORE-012 — Imagery Quality, Processing Version and Reprocessing Monitor (USGS Landsat / M2M, Extend, P2).
- YEL-CORE-012 — Electricity Data Revision and Geographic Coverage Monitor (Ember electricity data, Extend, P1).

See [approved map](../FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_2_CAPABILITY_AUDIT.md) for source rights and bounded evidence. Free-only; no paid fallback or production activation; all dataset rights and runtime gates retained.

## Free API batch 3 owner-approved scope
- YEL-CORE-005 — Patent Application and Priority Number Normalization (EPO OPS, Extend, P2).
- YEL-CORE-009 — Patent Document Availability and Provenance Monitor (EPO OPS, Extend, P2).
- YEL-CORE-008 — Patent Publication and Priority Lag Analysis (EPO OPS, Extend, P2).
- YEL-CORE-012 — Patent Legal Status Coverage and Revision Monitor (EPO OPS, Extend, P2).
- YEL-CORE-010 — Legal Citation Verification Guardrail (CourtListener, Extend, P2).
- Related: YEL-CORE-009 ↔ YEL-INTEL-014 — Public RECAP Document Availability Index.
- YEL-CORE-012 — Court Coverage, Corrections and Redaction Monitor (CourtListener, Extend, P2).
- YEL-CORE-009 — Power Market Pricing Geography and Settlement Metadata (Grid Status hosted API, Extend, P2).
- YEL-CORE-012 — Grid Dataset Availability and Revision Monitor (Grid Status hosted API, Extend, P2).
- YEL-CORE-006 — Electricity Market Interval, EIC and Currency Normalization (ENTSO-E, Extend, P2). Access deferred.
- YEL-CORE-012 — European Power Data Vintage and Missingness Monitor (ENTSO-E, Extend, P2). Access deferred.
- YEL-CORE-012 — PJM Feed Revision and Settlement Version Monitor (PJM Data Miner, Extend, P2). Access deferred.
- YEL-CORE-009 — PJM Internal-Only Data Rights and Export Gate (PJM Data Miner, Extend, P1). Access deferred.

See [approved map](../FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_3_CAPABILITY_AUDIT.md) for provider-specific evidence and rights. No paid access or production activation; PJM raw and derived data internal-only; ENTSO-E and PJM deferred; exact dataset rights and runtime enforcement gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-001 — YEL-ATLAS-001 — Commercial AIS message-family normalization (Extend); Normalize documented commercial position/static families, validity flags, times and units; exclude safety/control/binary payloads and noncommercial assets. Candidate sources: AISStream. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-002 — YEL-ATLAS-003 — Commercial vessel identity history (Extend); Version IMO/MMSI/name/type matches; preserve self-report vs registry and collisions; restrict to commercial assets. Candidate sources: AISStream; Equasis; IMO GISIS. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-003 — YEL-CORE-010 — Class A/B and long-range coverage segmentation (Extend); Report aggregate source/class coverage and missingness by broad region and historical period; no exact receiver maps. Candidate sources: AISStream. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-004 — YEL-CORE-011 — Streaming ingestion lifecycle and backpressure (Extend); After rights clearance, limit subscriptions, connection duration, buffer and retries; circuit breaker on errors, no automatic reconnect without budget. Candidate sources: AISStream. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-005 — YEL-CORE-012 — AIS schema version and unsupported-message inventory (Extend); Track message version and unknown schema counts, not safety/control contents; test fixtures only. Candidate sources: AISStream. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-006 — YEL-ATLAS-008 — Historical vessel observation density and sampling quality (Extend); Compute delayed, aggregated observation density and sampling intervals; distinguish traffic from coverage. Candidate sources: AISStream; MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-008 — YEL-ATLAS-009 — Reported versus observed destination confidence (Extend); Compare delayed aggregate historical completed trips and self-reported destinations with match uncertainty. Candidate sources: AISStream; MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-010 — YEL-CORE-009 — Transport observation retention and access policy (Extend); Source-specific retention, permitted purposes, redistribution, aggregation, license revision and deletion policy; deny by default. Candidate sources: AISStream; Global Fishing Watch; OpenSky. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream, Global Fishing Watch, OpenSky.
- B4-016 — YEL-ATLAS-076 — Historical apparent fishing event aggregation (Extend); Aggregate model event duration and count by gear and region; do not infer precise catch, conduct or individual vessel intent. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-018 — YEL-CORE-010 — Marine observational coverage and model disagreement (Extend); Compare aggregate AIS and independent satellite-derived detection coverage by period; exclude individual unbroadcast vessel detection or tracking. Candidate sources: Global Fishing Watch; MarineCadastre; Copernicus. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-019 — YEL-CORE-012 — Fishing activity model and dataset version registry (Extend); Pin datasets and model versions, track release notes, deprecations and output changes; no automatic bulk export. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-020 — YEL-ATLAS-042 — Fisheries region-report and tile aggregation controls (Extend); Permit only licensed coarse aggregated historical reports/tiles; bound area, time, rows and request count; no raw export. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-022 — YEL-ATLAS-076 — Fishery observation versus reported production calibration (Extend); Compare historical effort with official landings/capture output; quantify lag, classification error and missingness. Candidate sources: Global Fishing Watch; FAO Fishery and Aquaculture Statistics; NOAA Fisheries Commercial Landings. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-024 — YEL-ATLAS-033 — Historical commercial flight-route reconstruction quality (Extend); Compare historical aggregated route counts, inferred endpoints and coverage; no tracking of private aircraft or individual persons. Candidate sources: OpenSky; BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: OpenSky.
- B4-033 — YEL-CORE-009 — Airline traffic rights and public data coverage (Extend); Keep separate eligibility for REST states, inferred flights, experimental tracks, historical SQL/archive and curated data; no private or blocked-aircraft tracking. Candidate sources: OpenSky; BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: OpenSky.
- B4-034 — YEL-ATLAS-033 — Aviation schedule versus realized traffic reconciliation (Extend); Use authorized public aggregate scheduled/performed departures; distinguish cancellations and missing observations. Candidate sources: BTS; FAA Operations and Performance Data. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-044 — YEL-ATLAS-008 — Historical US commercial vessel activity archive (Extend); Use permitted MarineCadastre sample data, year-specific metadata, historical aggregation and bounded file budgets; no bulk download by default. Candidate sources: MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-059 — YEL-CORE-005 — Multisource transport identifier and geography crosswalk (Extend); Map commercial carrier, airport, port and country codes with valid dates, boundary differences and match confidence. Candidate sources: BTS; Eurostat; World Port Index; UNCTAD; MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-060 — YEL-CORE-009 — Transport data rights propagation across derived analytics (Extend); Carry dataset-specific restrictions into reports, graphs, models, caching, exports and fallback; no restricted-data laundering. Candidate sources: AISStream; Global Fishing Watch; OpenSky; PortWatch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream, Global Fishing Watch, OpenSky, PortWatch.
- B4-061 — YEL-CORE-019 — Transport coverage-aware source fallback (Extend); Select only permissioned no-cost sources with matching period/geography/metric; show unavailable when no lawful equivalent. Candidate sources: MarineCadastre; BTS; FAA Operations and Performance Data; Eurostat; USACE; NOAA Fisheries Commercial Landings; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-063 — YEL-CORE-011 — Cross-provider historical transport data refresh calendar (Extend); Track data publication cadence and changes for cleared sources; no automatic calls until budget, license and entitlement gates pass. Candidate sources: BTS; Eurostat; USACE; NOAA Fisheries Commercial Landings; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-001 — YEL-CORE-022 — Trading-session and exchange calendar engine (New); Version venue sessions, exchange timezone, daylight saving, holidays, early closes and missing days; no implied trading availability. Candidate sources: Twelve Data; Massive; Finnhub; Alpaca Market Data; Nasdaq Trader. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Twelve Data, Massive, Finnhub, Alpaca Market Data.
- B5-002 — YEL-CORE-010 — Venue-specific versus consolidated quote provenance (Extend); Preserve IEX versus SIP or other venue, bid/ask source, latency, timestamps and coverage; no conflation with national best bid/offer. Candidate sources: Alpaca Market Data; Massive; Tiingo; Twelve Data. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Tiingo, Twelve Data.
- B5-004 — YEL-CORE-010 — Historical trade and quote quality reconciliation (Extend); Validate condition codes, sequence, correction/cancel, timestamp precision, outliers and stale records; never silently overwrite originals. Candidate sources: Alpaca Market Data; Massive; Tiingo. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Tiingo.
- B5-006 — YEL-TERMINAL-032 — Raw versus adjusted price and total-return reconciliation (Extend); Retain split/dividend-adjustment conventions and vintage; distinguish price return, reinvested return and currency conversion; test against synthetic actions. Candidate sources: Tiingo; Massive; Twelve Data; Alpha Vantage; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Massive, Twelve Data, Alpha Vantage, Financial Modeling Prep.
- B5-007 — YEL-CORE-022 — Extended-hours and regular-session price separation (Extend); Record session flag, venue, trade conditions and separate volume; never mix incomplete sessions with closing prices. Candidate sources: Alpaca Market Data; Massive; Twelve Data. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Twelve Data.
- B5-010 — YEL-CORE-010 — Cross-asset observation frequency and aggregation policy (Extend); Record source interval, calendar, timezone and resampling method for equities, FX and eligible crypto; digital asset acquisition reserved for Batch 6. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; Alpaca Market Data. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo, Alpaca Market Data.
- B5-011 — YEL-MACRO-013 — Currency pair and base/quote consistency (Extend); Normalize pair direction, reciprocal conversions, fixing vs market quote and time; do not infer executable cross-rate. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; ECB. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo.
- B5-013 — YEL-CORE-013 — Corporate-action lifecycle and cash distribution taxonomy (Extend); Record announcement/ex/record/pay/effective dates, action type, factor, currency and revisions; support special dividends and spin-offs only where evidenced. Candidate sources: Alpaca Market Data; Tiingo; Massive; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Tiingo, Massive, Financial Modeling Prep.
- B5-014 — YEL-CORE-017 — Market-data subscription and feed entitlement matrix (Extend); Record provider plan, field, venue, delay, permitted purpose, persistence, display and derivatives rights; unknown blocked, no paid or anonymous workaround. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; Alpaca Market Data; Massive; Finnhub; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo, Alpaca Market Data, Massive, Finnhub, Financial Modeling Prep.
- B5-016 — YEL-CORE-007 — As-reported versus standardized financial fact comparison (Extend); Map original XBRL tags, dimensions, taxonomy and accepted-at timestamp; retain restatements; no normalization without lineage. Candidate sources: SEC EDGAR; Tiingo; Financial Modeling Prep; Finnhub. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Financial Modeling Prep, Finnhub.
- B5-026 — YEL-DEALS-009 — IPO and listing lifecycle calendar reconciliation (Extend); Differentiate filed, priced, listed, postponed and withdrawn; distinguish first trade from IPO date and direct listing. Candidate sources: SEC EDGAR; Nasdaq Trader; Financial Modeling Prep; Finnhub. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Financial Modeling Prep, Finnhub.
- B5-029 — YEL-BRAIN-005 — Financial statement extraction validation and restatement monitor (Extend); Compare original filing/table against structured facts, record amendments and accepted-at time; human review for material differences. Candidate sources: SEC EDGAR; SEC bulk; Tiingo; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Financial Modeling Prep.
- B5-035 — YEL-TERMINAL-063 — Continuous futures roll methodology and basis risk (New); Version explicit roll schedule, back-adjustment/ratio/return method, contract provenance, basis and gaps; no continuous data if price rights absent. Candidate sources: Massive; Alpha Vantage. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Massive, Alpha Vantage.
- B5-042 — YEL-CORE-007 — SEC XBRL dimensions and filing-level fact lineage (Extend); Handle companyfacts, submissions, filing context dimensions, accession, fiscal period and unit; verify facts against originals. Candidate sources: SEC EDGAR; SEC bulk. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-043 — YEL-CORE-008 — SEC filing acceptance-time and revision history (Extend); Record accepted-at vs reporting dates, amendments and availability lag; retain correction history with explicit point-in-time cutoff. Candidate sources: SEC EDGAR; SEC bulk. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-044 — YEL-CORE-002 — SEC company identifier and exchange directory joins (Extend); Join CIK, permitted ticker/exchange, FIGI and LEI with evidence and time validity; no assumed complete global coverage. Candidate sources: SEC EDGAR; OpenFIGI; GLEIF; Nasdaq Trader. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-050 — YEL-CORE-003 — Exchange listings and market status snapshot history (Extend); Record official directory date, market category, ETF/test flags and changes; historic delisting evidence separate from absence. Candidate sources: Nasdaq Trader; WFE. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): WFE.
- B5-053 — YEL-MACRO-013 — Official FX fixings and reference-rate history (Extend); Use official permitted fixings with timezone, direction and publication date; not tradable quotes. Candidate sources: ECB; Treasury; FRED. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-054 — YEL-MACRO-036 — Macro series rights-aware vintage extraction (Extend); Track series source, copyrighted status, release/vintage and API/archive restrictions; use original government source when necessary. Candidate sources: FRED; ALFRED; ECB. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-055 — YEL-UI-031 — Price source disagreement and missingness dashboard (New); Compare only lawfully obtained matching instrument/session/currency/adjustment records; display disagreement and data gaps, not synthetic truth. Candidate sources: OpenFIGI; Nasdaq Trader; SEC EDGAR; Massive; Alpaca Market Data; Twelve Data. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971. Restricted/deferred provider(s): Massive, Alpaca Market Data, Twelve Data.
- B5-056 — YEL-CORE-004 — Security-universe completeness and survivorship bias tests (Extend); Version as-of universe, historical listing evidence, delisting/return gaps and unresolved symbols; no silent use of current universe. Candidate sources: SEC EDGAR; OpenFIGI; Nasdaq Trader. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-057 — YEL-UI-031 — Data-feed staleness and observation timestamp diagnostics (Extend); Separate event, exchange, publication, receive and ingest timestamps; monitor delayed/closed-market observations without falsely claiming outage. Candidate sources: Alpaca Market Data; Massive; Twelve Data; Finnhub. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Twelve Data, Finnhub.
- B5-058 — YEL-QUANT-024 — Accounting factor reproducibility and filing-lag controls (Extend); Backtest only information available by decision date; version formula, fiscal mapping, data winsorization and restatements. Candidate sources: SEC EDGAR; SEC bulk. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-059 — YEL-RISK-002 — Corporate-action aware benchmark and portfolio return attribution (Extend); Normalize split, dividend, FX and valuation timestamps for permitted series; separate price and total return; no fabricated data. Candidate sources: SEC EDGAR; Tiingo; Massive. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Massive.
- B5-064 — YEL-CORE-018 — Provider credit-weight and rolling-budget accounting (Extend); Meter credits not just requests, unique symbols, bandwidth, per-plan and shared-account windows; fail closed on unknown headroom. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; Alpaca Market Data; Massive; Finnhub; Financial Modeling Prep; OpenFIGI. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo, Alpaca Market Data, Massive, Finnhub, Financial Modeling Prep.
- B5-065 — YEL-CORE-009 — Market-data rights inheritance and deletion workflow (Extend); Track persistence, purpose, retention/expiry, derived/export/AI rights and deletion obligations; no cache or raw storage for prohibited plans. Candidate sources: Tiingo; Massive; Financial Modeling Prep; Twelve Data; Finnhub; FINRA. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Massive, Financial Modeling Prep, Twelve Data, Finnhub.
- B5-066 — YEL-CORE-019 — Free-only provider selection and synthetic test fixtures (Extend); Prefer exact equivalent authorized source; reject paid endpoint, trials, upgrade, order routes and unlicensed fallback; synthetic test restricted schemas. Candidate sources: OpenFIGI; CFTC; SEC EDGAR; Treasury; GLEIF. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-067 — YEL-CORE-011 — Legacy connector and endpoint deprecation migration (Extend); Pin stable documented versions, identify legacy endpoints, gate entitlement before switching; no paid replacement or loss of existing functions. Candidate sources: Financial Modeling Prep; Massive; OpenFIGI. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971. Restricted/deferred provider(s): Financial Modeling Prep, Massive.


## Final Batch 6/7 owner-approved reconciliation
- YEL-CORE-005 (B6-001): Crypto asset identity, chain and contract mapping; quote reconciliation — Match asset IDs/network/contract and quote time/currency; distinguish wrapped assets and symbol collisions; show disagreement, no automatic merge. Sources: CoinMarketCap; CoinGecko.
- YEL-CORE-010 (B6-009): Digital asset historical quality and depeg/liquidity stress — Validate gaps and stale observations; hypothetical depeg and liquidity shocks with sensitivity and no execution; extends existing risk and quality engines. Sources: CoinMarketCap; CoinGecko; DefiLlama.
- YEL-CORE-012 (B7-009): Agricultural release calendar and revision tracking — Record release timestamp, vintage, revisions, source and suppression flags; no imputation as actual. Sources: USDA NASS bulk; USDA FAS Open Data; USDA ERS ARMS.
