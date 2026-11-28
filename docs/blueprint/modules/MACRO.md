# Global macro

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-MACRO-001 | Country profiles | Planned / unverified |
| YEL-MACRO-002 | Country comparison | Planned / unverified |
| YEL-MACRO-003 | Economic screening | Planned / unverified |
| YEL-MACRO-004 | GDP | Partial / repo evidence; untested |
| YEL-MACRO-005 | Inflation CPI PPI | Partial / repo evidence; untested |
| YEL-MACRO-006 | Employment | Partial / repo evidence; untested |
| YEL-MACRO-007 | Central banks | Planned / unverified |
| YEL-MACRO-008 | Interest rates | Partial / repo evidence; untested |
| YEL-MACRO-009 | Yield curves | Planned / unverified |
| YEL-MACRO-010 | Sovereign debt | Planned / unverified |
| YEL-MACRO-011 | Fiscal health | Planned / unverified |
| YEL-MACRO-012 | Trade | Planned / unverified |
| YEL-MACRO-013 | FX | Planned / unverified |
| YEL-MACRO-014 | FDI | Planned / unverified |
| YEL-MACRO-015 | Demographics | Planned / unverified |
| YEL-MACRO-016 | Productivity | Planned / unverified |
| YEL-MACRO-017 | Reserves | Planned / unverified |
| YEL-MACRO-018 | Balance of payments | Planned / unverified |
| YEL-MACRO-019 | Recession indicators | Planned / unverified |
| YEL-MACRO-020 | Financial crisis indicators | Planned / unverified |
| YEL-MACRO-021 | Governance and political risk | Planned / unverified |
| YEL-MACRO-022 | Forecasts | Planned / unverified |
| YEL-MACRO-023 | Sanctions | Planned / unverified |
| YEL-MACRO-024 | Tariffs | Planned / unverified |
| YEL-MACRO-025 | Energy dependence | Planned / unverified |
| YEL-MACRO-026 | Emerging markets | Planned / unverified |
| YEL-MACRO-027 | Economic cycles | Planned / unverified |
| YEL-MACRO-028 | Investment attractiveness | Planned / unverified |
| YEL-MACRO-029 | Housing | Planned / unverified |
| YEL-MACRO-030 | Construction | Planned / unverified |
| YEL-MACRO-031 | Consumer sentiment | Planned / unverified |
| YEL-MACRO-032 | Money supply | Planned / unverified |
| YEL-MACRO-033 | Commodity reference prices | Planned / unverified |
| YEL-MACRO-034 | Oil inventories | Partial / repo evidence; untested |
| YEL-MACRO-035 | Economic calendar | Planned / unverified |
| YEL-MACRO-036 | Economic vintages | Planned / unverified |
| YEL-MACRO-037 | Country scoring | Planned / unverified |
| YEL-MACRO-038 | Sector sensitivity | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-MACRO-020 | Systemic financial stress monitor | Existing ID — expanded scope, status unchanged |
| YEL-MACRO-039 | Repo market monitor | New — planned / unverified |
| YEL-MACRO-040 | Primary dealer positioning | New — planned / unverified |
| YEL-MACRO-007 | Central bank liquidity analysis | Existing ID — expanded scope, status unchanged |
| YEL-MACRO-041 | Credit cycle dashboard | New — planned / unverified |
| YEL-MACRO-023 | Entity sanctions screening | Existing ID — expanded scope, status unchanged |
| YEL-MACRO-042 | Trade value-added analysis | New — planned / unverified |
| YEL-MACRO-043 | Import dependency scoring | New — planned / unverified |
| YEL-MACRO-044 | Export concentration scoring | New — planned / unverified |
| YEL-MACRO-045 | Industrial production proxy | New — planned / unverified |
| YEL-MACRO-046 | Regional wage pressure | New — planned / unverified |

## Global monitoring expansion — proposed

- YEL-MACRO-047 — Global economic activity and leading indicator monitor: Show source index, region, frequency, baseline, release date and vintage; distinguish US from global and trend from growth.
- YEL-MACRO-048 — Global supply chain pressure and trade nowcast monitor: Compare separately sourced pressure indices, shipping proxies and official trade; distinguish nowcast from confirmed data.
- YEL-MACRO-049 — Policy uncertainty and geopolitical risk index monitor: Show text-based indices with methodology, geography, cadence and vintage; not direct probability of conflict.
- YEL-MACRO-025 — extended scope: Country energy self-sufficiency, electricity mix, import reliance and fuel dependence.
- YEL-MACRO-034 — extended scope: Expand oil inventories to dated petroleum balances and natural gas storage with source-defined units and geography.
- YEL-MACRO-033 — extended scope: Global food, energy, industrial metals and agricultural reference price baskets, not licensed real-time futures.
- YEL-MACRO-020 — extended scope: Financial conditions and market stress monitor; optional licensed historical implied volatility.
See [Global monitoring plan](../GLOBAL_MONITORING_PLAN.md).

## NASA expansion — approved scope; implementation pending

- YEL-MACRO-050 — Satellite-derived regional economic activity index (new ID): Aggregate QA-filtered monthly radiance over stable regions, normalize seasonal and coverage effects, compare out-of-sample with GDP or independent activity data; do not call radiance GDP.
- YEL-MACRO-045 — Regional industrial activity proxy (expanded scope): Validate against independent industrial output and demand series; account for seasonality and lighting/pollution changes; no plant-specific output inference.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## EIA approved scope
- MACRO-033: matched-unit energy spreads and illustrative refining margins.
- MACRO-034: seasonal inventory deviations with historical vintages.
- MACRO-051: household energy affordability, matched aggregate survey and income definitions.
- MACRO-052: forecast revisions and accuracy, horizon/edition and actual vintage.
- MACRO-053: energy intensity and efficiency comparisons with consistent denominators.
- MACRO-043: petroleum import composition and concentration.
- MACRO-035: EIA release/revision calendar.
- MACRO-045: out-of-sample energy demand nowcast validation.
See [EIA approved capabilities](../EIA_APPROVED_CAPABILITIES.md) for permanent IDs, acceptance criteria, licensing and bulk ingestion gates.

## BEA approved specifications
- YEL-MACRO-005 — PCE inflation and spending decomposition (Extend existing): Separate headline/core PCE, price/quantity/current dollar, weights and contributions; reconcile official aggregates; no summing chained-dollar series. Verify price vs spending basis and annualization.
- YEL-MACRO-054 — Corporate profit cycle and national income bridge (New permanent ID): Track profits with/without IVA/CCAdj, domestic vs rest-of-world, gross domestic income and GDP discrepancy; aggregate not SEC earnings. Check GDP/GDI discrepancy sign and profit adjustment identity.
- YEL-MACRO-055 — Household income, saving and purchasing power dashboard (New permanent ID): Real/nominal disposable income, saving rate, transfers and PCE; consistent population, periods and denominators. Use published saving rate or personal saving / disposable personal income; no median/aggregate substitution.
- YEL-MACRO-056 — Capital formation, depreciation and asset-age monitor (New permanent ID): Net stocks vs gross investment, current cost vs chain indexes, economic vs book depreciation; age by asset/industry. No book-value substitution; match asset vintages.
- YEL-MACRO-038 — Industry GDP and output growth contribution monitor (Extend existing): Distinguish value added from gross output and use official contribution measures; validate industry classification and vintages. Flag corrected 2015Q1–2018Q4 industry series; reconcile current-dollar identities.
- YEL-EXPOSURE-027 — Industry input-cost and value-added structure (Extend existing): Input share by energy/materials/services, labor compensation and gross operating surplus; compatible current-dollar denominator; not corporate margin. Gross operating surplus is not EBIT.
- YEL-MACRO-016 — KLEMS productivity and growth attribution (Extend existing): Separate capital, labor, energy, materials, services and TFP; use official contributions and disclose methodology/coverage. Use BEA/BLS integrated accounts; no causal technology attribution.
- YEL-MACRO-043 — Industry import reliance and supply concentration (Extend existing): Use appropriate import-use denominators and residual; no claim national I-O identifies a foreign supplier or bilateral origin; supplement UN Comtrade as appropriate. Unknown share explicit; national I-O cannot establish partner origin.
- YEL-MACRO-004 — Regional economic profiles and location comparison (Extend existing): State/county GDP, per capita income, jobs and wage/industry mix, compatible geography and release vintage; historical metro coverage flagged. FIPS as strings; residence vs workplace basis; geography vintage.
- YEL-MACRO-057 — Regional real purchasing power and cost-of-living comparison (New permanent ID): Use RPP and official real income/PCE where available; RPP is spatial price level, not inflation; metro discontinued series flagged. RPP spatial index, not local CPI; official base and release vintage.
- YEL-MACRO-058 — Regional industry specialization and growth decomposition (New permanent ID): Location quotients using matched employment or value-added shares; shift-share accounting with labeled base and period; suppressed values not zero. LQ=(local industry/local total)/(reference industry/reference total); reject zero or suppressed denominators; check shift-share identity.
- YEL-MACRO-014 — US inbound/outbound investment and affiliate footprint (Extend existing): Separate position, flow and income from affiliate activities; inward/outward and immediate/ultimate owner as published; no company-level inference. FDI positions/flows/income distinct from operating activity.
- YEL-EXPOSURE-031 — Multinational activity and overseas operating exposure (New permanent ID): Aggregate affiliate sales, jobs, capex, value added, R&D and trade by geography/industry; ownership and residence definitions; confidentiality suppression honored. Flag discontinued AMNE fields, ownership threshold and publication lag; no suppression reconstruction.
- YEL-MACRO-014 — New FDI establishment, acquisition and expansion monitor (Extend existing): Separate investment type, expenditures, planned vs realized and discontinued tables; annual publication lag; no deal prediction. Distinguish preliminary/revised releases and acquisition/establishment/expansion.
- YEL-MACRO-012 — Cross-border services and affiliate delivery specialization (Extend existing): Cross-border exports/imports separately from affiliate sales; partner and service classification, affiliated/unaffiliated; no double counting. No overlap double counting across modes of supply.
- YEL-MACRO-018 — External balance sheet and capital-flow reconciliation (Extend existing): Separate stock from flow and valuation/exchange-rate changes; reconcile net position only when published identities align; report discrepancies. Opening + transactions + other changes = closing within disclosed tolerance; residual explicit.
- YEL-MACRO-036 — Economic release revisions and vintage comparison (Extend existing): Record first release/revisions and real availability time; archive snapshots; no reconstructed point-in-time claim from current API. No lookahead; actual release time separate from retrieval.
- YEL-MACRO-059 — Special-sector satellite accounts library (New permanent ID): Comparable sector value added/jobs/output; historical digital/tourism/arts/marine/space/small business labels; outdoor recreation and health coverage; no double counting with GDP. No summing overlapping sector GDP; label experimental or discontinued accounts.
- YEL-MACRO-060 — Income distribution and experimental economic accounts (New permanent ID): Aggregate quintiles and experimental estimates; definitions, methodology and uncertainty; no individual inference. Equivalized household population and weights; unpaid household production outside core GDP.
- YEL-MACRO-041 — Integrated sector balance sheets and financial positions (Extend existing): Sector net worth, assets/liabilities and transactions; consolidate consistently; align BEA/Fed vintages; avoid adding incompatible totals. BEA publication retired; use Fed Z.1 current joint accounts with June 11 2026 table renumbering; reconcile sector flows/revaluation and balance sheets.
See [BEA approved capabilities](../BEA_APPROVED_CAPABILITIES.md); no runtime or entitlement claims.

## Companies House owner-approved scope
- YEL-MACRO-061 — Business Formation Monitor (New).
- YEL-MACRO-058 — Regional business concentration (Extend).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## FINRA owner-approved scope
- YEL-MACRO-062 — Broker-Dealer Industry Monitor (New).
See [approved map](../FINRA_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Seven requests passed, five sampled datasets only. Authorized noncommercial research only; no paid fallback or upgrade, proposed 1 GB/month local cap, rights and runtime metering pending.

## UN Comtrade owner-approved scope
- YEL-MACRO-012 — Global Commodity Trade Explorer (Extend).
- YEL-MACRO-012 — Bilateral Trade Balance Monitor (Extend).
- YEL-MACRO-063 — International Services Trade Dashboard (New).
- YEL-MACRO-064 — Economic Complexity Indicators (New).
- YEL-MACRO-064 — Revealed Comparative Advantage Analysis (Extend).
- YEL-MACRO-043 — Import Dependency Analysis (Extend).
- YEL-MACRO-044 — Export Concentration Analysis (Extend).
- YEL-MACRO-048 — Trade Growth and Seasonality (Extend).
- YEL-MACRO-012 — Global Market Share Analysis (Extend).
- YEL-MACRO-025 — Energy Import and Export Dependencies (Extend).
- YEL-MACRO-065 — Bilateral Trade Discrepancy Monitor (New).
- YEL-MACRO-033 — Standard Unit Value Analysis (Extend).
- YEL-MACRO-047 — Monthly Bulletin of Statistics Integration (Extend).
- YEL-MACRO-012 — Detailed Tariff-Line Explorer (Extend).
See [approved map](../COMTRADE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Five HTTP 200; four nonempty samples, annual services empty. Country-level evidence only; free access with attribution, no raw external redistribution, no paid fallback or upgrade; runtime quota enforcement and remaining data/rights pending.

## Free API batch 1 owner-approved scope
- YEL-MACRO-024 — US Tariff Intelligence Dashboard (USITC DataWeb, Extend).
- YEL-MACRO-024 — Free Trade Agreement Utilization Analysis (USITC DataWeb, Extend).
- YEL-MACRO-024 — Effective Duty Rate Analysis (USITC DataWeb, Extend).
- YEL-MACRO-012 — Imports for Consumption versus General Imports (USITC DataWeb, Extend).
- YEL-MACRO-012 — Domestic Exports and Reexports Analysis (USITC DataWeb, Extend).
- YEL-MACRO-024 — Special Import Program Monitor (USITC DataWeb, Extend).
- YEL-MACRO-005 — Detailed Inflation Components Dashboard (BLS, Extend).
- YEL-MACRO-005 — Producer Price and Industry Cost Intelligence (BLS, Extend).
- YEL-MACRO-066 — Job Openings and Labor Turnover Monitor (BLS, New).
- YEL-MACRO-046 — Employment Cost Index Analysis (BLS, Extend).
- YEL-MACRO-046 — Occupational Wage Intelligence (BLS, Extend).
- YEL-MACRO-016 — Labor Productivity and Unit Labor Cost Monitor (BLS, Extend).
- YEL-MACRO-005 — Import and Export Price Index Analysis (BLS, Extend).
- YEL-MACRO-055 — Consumer Expenditure Intelligence (BLS, Extend).
- YEL-MACRO-061 — Business Employment Dynamics (BLS, Extend).
- YEL-MACRO-067 — Regional Economic Intelligence Dashboard (Census, New).
- YEL-MACRO-015 — Population and Migration Intelligence (Census, Extend).
- YEL-MACRO-055 — Regional Household Income Analysis (Census, Extend).
- YEL-MACRO-029 — Housing and Construction Market Intelligence (Census, Extend).
- YEL-MACRO-067 — County and ZIP Code Business Activity (Census, Extend).
- YEL-MACRO-061 — Business Formation and Survival Analysis (Census, Extend).
- YEL-MACRO-058 — Economic Census Industry Benchmarks (Census, Extend).
- YEL-MACRO-006 — Quarterly Workforce Indicators (Census, Extend).
- YEL-MACRO-068 — Postsecondary Employment Outcomes (Census, New).
- YEL-MACRO-047 — Retail and Wholesale Economic Indicators (Census, Extend).
- YEL-MACRO-045 — Manufacturing Activity Intelligence (Census, Extend).
- YEL-MACRO-067 — Demographic Market Opportunity Screener (Census, Extend).
- YEL-MACRO-024 — Global Tariff and Market Access Monitor (WTO, Extend).
- YEL-MACRO-069 — Trade Facilitation Intelligence (WTO, New).
- YEL-MACRO-069 — Customs Single Window Monitor (WTO, Extend).
- YEL-MACRO-024 — Preferential and Bound Tariff Comparison (WTO, Extend).
- YEL-MACRO-063 — International Services Trade Indicators (WTO, Extend).
- YEL-MACRO-070 — Agricultural Land Value Intelligence (USDA, New).
- YEL-MACRO-046 — Agricultural Labor and Wage Analysis (USDA, Extend).
See [approved map](../FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_1_CAPABILITY_AUDIT.md) for source-specific rights and test limits. Six providers passed bounded verification; USDA missing, deferred until last. No paid access, production activation or quota enforcement claim.

## Free API batch 2 owner-approved scope
- Related: YEL-MACRO-038 ↔ YEL-EXPOSURE-030 — Climate-Adjusted Sector and Regional Exposure.
- Related: YEL-MACRO-025 ↔ YEL-ATLAS-047 — Global Electricity Demand and Per-Capita Consumption.
- YEL-MACRO-025 — Electricity Transition and Renewable Penetration Indicators (Ember electricity data, Extend, P2).

See [approved map](../FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_2_CAPABILITY_AUDIT.md) for source rights and bounded evidence. Free-only; no paid fallback or production activation; all dataset rights and runtime gates retained.

## Free API batch 3 owner-approved scope
- Related: YEL-MACRO-052 ↔ YEL-ATLAS-047 — Regional Power Demand and Forecast Dashboard.
- Related: YEL-MACRO-025 ↔ YEL-ATLAS-073 — Interregional Electricity Interchange Monitor.
- Related: YEL-MACRO-052 ↔ YEL-ATLAS-047 — European Electricity Load and Forecasts. Access deferred.
- Related: YEL-MACRO-025 ↔ YEL-ATLAS-073 — Cross-Border Power Flow and Scheduled Exchange Monitor. Access deferred.
- Related: YEL-MACRO-025 ↔ YEL-ATLAS-073 — Interconnector Market Capacity and Allocation Research. Access deferred.
- YEL-MACRO-025 — European Energy Import Dependence and Price Divergence (ENTSO-E, Extend, P2). Access deferred.
- Related: YEL-MACRO-052 ↔ YEL-ATLAS-047 — PJM Aggregate Load and Load Forecast Research. Access deferred.
- Related: YEL-MACRO-025 ↔ YEL-ATLAS-047 — PJM Generation Mix and Interchange Research. Access deferred.

See [approved map](../FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_3_CAPABILITY_AUDIT.md) for provider-specific evidence and rights. No paid access or production activation; PJM raw and derived data internal-only; ENTSO-E and PJM deferred; exact dataset rights and runtime enforcement gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-029 — YEL-TERMINAL-055 — Airline operating economics and unit-cost monitor (New); Calculate reported airline yield, RASM/CASM and operating cost breakdown using consistent reporting scope and units. Candidate sources: BTS; SEC EDGAR. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-031 — YEL-ATLAS-034 — Air freight volume and capacity dashboard (Extend); Report freight/mail mass, cargo capacity where available and freight ton-distance; not inferred solely from flight frequency. Candidate sources: BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-036 — YEL-ATLAS-035 — Aviation tourism and services-trade bridge (Extend); Align official passenger volumes, tourism counts and travel-services receipts; avoid equating transit passengers with visitors. Candidate sources: BTS; Eurostat; BEA travel and tourism; UN Comtrade; WTO. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-040 — YEL-ATLAS-081 — Liner shipping connectivity and bilateral service indices (New); Compare published country/port connectivity indices and bilateral service metrics, with vintages and methodology; no live route optimization. Candidate sources: UNCTAD. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-042 — YEL-MACRO-071 — Maritime freight-rate and transport-cost monitor (New); Compare permitted freight rate series with route class, currency, container size, contract/spot basis and historical date. Candidate sources: UNCTAD; World Bank; FRED. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-043 — YEL-MACRO-048 — Historical port-activity nowcast calibration (Extend); Compare licensed historical port-call estimates with official reported cargo and seasonal baselines; quantify errors. Candidate sources: PortWatch; BTS; USACE. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: PortWatch.
- B4-045 — YEL-INTEL-047 — Fisheries and aquaculture production statistics (New); Compare capture/aquaculture output by species, country and year; distinguish live weight and processed weight. Candidate sources: FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-046 — YEL-INTEL-048 — Commercial seafood landings and value analytics (New); Compare public aggregate landed weight, ex-vessel value and implied unit prices; preserve confidentiality suppression. Candidate sources: NOAA Fisheries Commercial Landings. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-047 — YEL-MACRO-012 — Seafood commodity trade and processing balance (Extend); Join official seafood product trade and production with species/HS mapping; avoid double counting re-exports. Candidate sources: FAO Fishery and Aquaculture Statistics; NOAA Fisheries Commercial Landings; UN Comtrade. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-048 — YEL-MACRO-058 — Port and maritime labor and economic contribution (Extend); Use published employment, payroll and output for transportation sectors; geographic and industry coverage explicit. Candidate sources: BLS QCEW; BEA marine and coastal economy; BEA industry accounts. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-052 — YEL-MACRO-048 — Trade-volume and transport-activity divergence monitor (Extend); Compare licensed traffic proxies with customs volumes using release vintages, coverage and lag; explain divergence rather than flag misconduct. Candidate sources: PortWatch; BTS; USACE; UN Comtrade. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: PortWatch.
- B4-054 — YEL-ATLAS-028 — Energy commodity transport and inventory triangulation (Extend); Reconcile aggregate historical transport indicators with published inventories and trade; no exact cargo or individual vessel claims. Candidate sources: EIA; UN Comtrade; USACE; PortWatch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: PortWatch.
- B4-056 — YEL-QUANT-024 — Transportation activity as point-in-time economic factors (Extend); Archive source vintages, publication dates, lags and out-of-sample tests; no look-ahead bias or performance guarantees. Candidate sources: BTS; USACE; UN Comtrade; FRED. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-011 — YEL-MACRO-013 — Currency pair and base/quote consistency (Extend); Normalize pair direction, reciprocal conversions, fixing vs market quote and time; do not infer executable cross-rate. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; ECB. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo.
- B5-021 — YEL-TERMINAL-059 — Earnings event calendar confidence and time-of-day (Extend); Record announced vs estimated event, BMO/AMC, timezone, revisions and filing evidence; no implied exact time. Candidate sources: Alpha Vantage; Finnhub; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpha Vantage, Finnhub, Financial Modeling Prep.
- B5-034 — YEL-TERMINAL-062 — Futures term structure and carry analytics (New); Separate contract month, settlement, contract multiplier and roll; CFTC positioning is not price; use lawful price source or mark unavailable. Candidate sources: Massive; CFTC; Treasury. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971. Restricted/deferred provider(s): Massive.
- B5-039 — YEL-MACRO-009 — Nominal and inflation-linked sovereign curve analytics (Extend); Separate par vs zero vs real yield curves, dates, maturities and conventions; breakeven inflation not pure expectations. Candidate sources: Treasury; FRED; ECB. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-040 — YEL-DEALS-037 — Treasury auction demand and allocation dashboard (New); Track auction announcements/results, bid-to-cover, accepted amounts and bidder categories where disclosed; distinguish auction yield from secondary price. Candidate sources: Treasury. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-041 — YEL-DEALS-027 — Treasury issuance and buyback lifecycle analytics (Extend); Aggregate announced/settled issuance and buyback results with security type, maturity, date and redemption; no dealer-level inferences. Candidate sources: Treasury. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-047 — YEL-TERMINAL-064 — Money market fund portfolio and maturity intelligence (New); Use public Form N-MFP dataset where authorized, fund category, WAM/WAL, assets and reported holdings; historical disclosure not real-time liquidity. Candidate sources: SEC bulk; SEC Form N-MFP. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-051 — YEL-MACRO-047 — Global exchange activity and market capitalization statistics (Extend); Use permitted aggregate exchange metrics, currency, domestic/foreign listings and frequency; no inference of constituent prices. Candidate sources: WFE; World Bank. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): WFE.
- B5-053 — YEL-MACRO-013 — Official FX fixings and reference-rate history (Extend); Use official permitted fixings with timezone, direction and publication date; not tradable quotes. Candidate sources: ECB; Treasury; FRED. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-054 — YEL-MACRO-036 — Macro series rights-aware vintage extraction (Extend); Track series source, copyrighted status, release/vintage and API/archive restrictions; use original government source when necessary. Candidate sources: FRED; ALFRED; ECB. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-061 — YEL-MACRO-038 — Fundamentals-to-macro exposure decomposition (Extend); Link disclosed revenue/sector exposures and official macro variables; quantify uncertainty, no causal assertion. Candidate sources: SEC EDGAR; Treasury; ECB; BEA. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-063 — YEL-EQUITY-011 — CFTC positioning and commodity macro triangulation (Extend); Combine aggregate positioning with official energy/commodity indicators and reporting dates; no exact timing or predictive guarantee. Candidate sources: CFTC; EIA; World Bank Pink Sheet. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
Restore explicit source mappings for GSCPI, Kiel, OECD CLI, Dallas WEI, Chicago NFCI, GPR, EPU/WUI, FAO and World Bank baskets, VIX and PortWatch. USDA aggregate trade, farm economics, inventories and reference prices; distinguish survey vs forecast, vintages and units.


## Final Batch 6/7 owner-approved reconciliation
- YEL-MACRO-072 (B6-014): Federal spending accounts and agency allocation dashboard — Distinguish budget authority, obligations and outlays; reconcile fiscal years, accounts and agency definitions. Sources: USAspending; Treasury.
- YEL-MACRO-023 (B6-024): Sanctions-list deltas and entity matching — Track list authority, date, aliases and identifiers with human review; no name-only sanctions decision. Sources: OFAC; GLEIF.
- YEL-MACRO-033 (B7-003): Agricultural commodity reference prices — Label geography, grade, currency, units and release dates; reference vs traded prices distinct. Sources: USDA NASS bulk; World Bank Pink Sheet; FAO Food Price Index.
- YEL-MACRO-073 (B7-004): Global agricultural supply and demand balance sheets — Compute stocks-to-use from consistent PSD definitions, marketing year and forecast vintage; distinguish revised vs original and missing cells. Sources: USDA FAS Open Data.
- YEL-MACRO-074 (B7-005): Weekly agricultural export sales and shipment divergence — Compare reported sales, outstanding commitments and shipments on matched commodity, destination and marketing year; no inferred cargo. Sources: USDA FAS Open Data.
- YEL-MACRO-012 (B7-006): Agricultural trade and import dependency — Align GATS commodity codes, partner geography, value/volume and mirror data; avoid inconsistent denominators. Sources: USDA FAS Open Data; UN Comtrade.
- YEL-MACRO-043 (B7-006): Agricultural trade and import dependency — Align GATS commodity codes, partner geography, value/volume and mirror data; avoid inconsistent denominators. Sources: USDA FAS Open Data; UN Comtrade.
- YEL-MACRO-070 (B7-007): Farm income, costs, leverage and land values — Use aggregate survey weights, farm type, region, year and uncertainty; distinguish land value from business balance sheet. Sources: USDA ERS ARMS; USDA NASS bulk.
- YEL-MACRO-035 (B7-009): Agricultural release calendar and revision tracking — Record release timestamp, vintage, revisions, source and suppression flags; no imputation as actual. Sources: USDA NASS bulk; USDA FAS Open Data; USDA ERS ARMS.
