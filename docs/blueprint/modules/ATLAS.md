# Atlas and transport

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-ATLAS-001 | Commercial vessel AIS | Planned / unverified |
| YEL-ATLAS-002 | Commercial aircraft ADS-B | Planned / unverified |
| YEL-ATLAS-003 | Vessel identity and specifications | Planned / unverified |
| YEL-ATLAS-004 | Registered owner | Planned / unverified |
| YEL-ATLAS-005 | Beneficial owner where disclosed | Planned / unverified |
| YEL-ATLAS-006 | Operator and manager | Planned / unverified |
| YEL-ATLAS-007 | Flag registry | Planned / unverified |
| YEL-ATLAS-008 | Historical vessel routes | Planned / unverified |
| YEL-ATLAS-009 | Reported destination and ETA | Planned / unverified |
| YEL-ATLAS-010 | Draught | Planned / unverified |
| YEL-ATLAS-011 | Vessel capacity | Planned / unverified |
| YEL-ATLAS-012 | Cargo classification | Planned / unverified |
| YEL-ATLAS-013 | Cargo quantity ranges | Planned / unverified |
| YEL-ATLAS-014 | Charterer and cargo parties where disclosed | Planned / unverified |
| YEL-ATLAS-015 | Sanctions | Planned / unverified |
| YEL-ATLAS-016 | Port directory | Planned / unverified |
| YEL-ATLAS-017 | Arrivals and departures | Planned / unverified |
| YEL-ATLAS-018 | Congestion | Planned / unverified |
| YEL-ATLAS-019 | Throughput | Planned / unverified |
| YEL-ATLAS-020 | Trade statistics | Planned / unverified |
| YEL-ATLAS-021 | Terminal ownership and capacity | Planned / unverified |
| YEL-ATLAS-022 | Waiting times | Planned / unverified |
| YEL-ATLAS-023 | Oil and LNG terminal activity | Planned / unverified |
| YEL-ATLAS-024 | Port infrastructure and exposure | Planned / unverified |
| YEL-ATLAS-025 | Trade corridors | Planned / unverified |
| YEL-ATLAS-026 | Floating storage estimates | Planned / unverified |
| YEL-ATLAS-027 | Fleet utilization | Planned / unverified |
| YEL-ATLAS-028 | Commodity flow estimates | Planned / unverified |
| YEL-ATLAS-029 | Aircraft identity and type | Planned / unverified |
| YEL-ATLAS-030 | Airline and flight number | Planned / unverified |
| YEL-ATLAS-031 | Altitude speed and direction | Planned / unverified |
| YEL-ATLAS-032 | Airport directory | Planned / unverified |
| YEL-ATLAS-033 | Commercial flight activity | Planned / unverified |
| YEL-ATLAS-034 | Air cargo frequency | Planned / unverified |
| YEL-ATLAS-035 | Tourism indicators | Planned / unverified |
| YEL-ATLAS-036 | Aviation fuel demand estimates | Planned / unverified |
| YEL-ATLAS-037 | Satellite imagery Sentinel-1 and Sentinel-2 | Planned / unverified |
| YEL-ATLAS-038 | Nighttime lights | Planned / unverified |
| YEL-ATLAS-039 | Weather | Planned / unverified |
| YEL-ATLAS-040 | Refineries pipelines offshore assets | Planned / unverified |
| YEL-ATLAS-041 | Geospatial event detection | Planned / unverified |
| YEL-ATLAS-042 | Selectable map layers | Planned / unverified |
| YEL-ATLAS-043 | Asset-company links | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-ATLAS-044 | Satellite fire detection | New — planned / unverified |
| YEL-ATLAS-045 | Weather-adjusted economic activity | New — planned / unverified |

## Global monitoring expansion — proposed

- YEL-ATLAS-046 — Renewable energy resource and weather potential: Estimate wind/solar potential at declared resolution with weather model and capacity assumptions; separate from observed generation.
- YEL-ATLAS-047 — Electricity generation mix and emissions intensity: Show MW vs MWh and gCO2e/kWh methodology, imports, missing fuel categories, timezones and zone coverage.
- YEL-ATLAS-048 — Drought, flood and water stress monitoring: Track dated observed and forecast hazards separately; show regional coverage and probability/uncertainty; never infer facility loss.
- YEL-ATLAS-039 — extended scope: Global weather forecast and historical weather panels; precipitation, wind, temperature, storm alerts and model issue/valid time.
- YEL-ATLAS-040 — extended scope: Global energy infrastructure inventory by fuel, status and dated capacity; not live plant operations.
- YEL-ATLAS-045 — extended scope: Weather-adjusted economic activity with degree days, seasonality, validation and error metrics.
- YEL-ATLAS-018 — extended scope: Port congestion, trade lane disruption and high-frequency trade proxies; no exact cargo assertion.
See [Global monitoring plan](../GLOBAL_MONITORING_PLAN.md).

## NASA expansion — approved scope; implementation pending

- YEL-ATLAS-049 — Urban expansion and land-use change monitor (new ID): Compare aligned cloud-masked seasonal imagery and validated land-cover classification; report area, accuracy, date and uncertainty; no parcel-level construction claim without evidence.
- YEL-ATLAS-050 — Soil moisture intelligence (new ID): Display volumetric units, surface/root-zone distinction, resolution, uncertainty, freeze/thaw and retrieval flags; no field-scale precision.
- YEL-ATLAS-048 — Global groundwater and water scarcity monitor (expanded scope): Track total water storage anomaly separately from groundwater residual; subtract independently estimated snow/soil/surface components with uncertainty; scarcity needs demand data; no aquifer-level precision.
- YEL-ATLAS-051 — Vegetation health index (new ID): Show NDVI and EVI plus documented anomaly baseline and optional validated composite; QA, crop mask and seasonal history required; not direct plant health diagnosis.
- YEL-ATLAS-052 — Atmospheric pollution dashboard (new ID): Show pollutant, column units, quality, North American daytime coverage for TEMPO; surface concentrations only from validated independent data/model.
- YEL-ATLAS-053 — Regional emissions trends (new ID): Separate measured atmospheric concentrations, reported emissions inventories and modeled flux; validate inversion before labeling an emissions estimate; no facility attribution.
- YEL-ATLAS-054 — Ocean temperature anomaly monitor (new ID): Compute anomalies against stated climatology, area-weight grid cells, preserve analysis vs observation, latency and coverage; no implied exact fishery output.
- YEL-ATLAS-048 — Snowpack and water resource monitoring (expanded scope): Separate snow extent, water equivalent and storage; use validated model or independent SWE data where available; mark cloud and coverage gaps.
- YEL-ATLAS-055 — Space-weather risk dashboard (new ID): Show source event IDs, observed versus modeled event times, uncertainty and updates; no outage claim from event alone; aggregate research only.
- YEL-ATLAS-055 — Satellite communications disruption research (expanded scope): Compare publicly reported service disruptions with dated space-weather events at aggregate level; distinguish coincidence from causal evidence; no targeting, vulnerabilities or precise operational asset tracking.
- YEL-ATLAS-056 — Satellite dataset search engine (new ID): Search collections and granules by region, date, variable, version and resolution; expose access constraints, DOI, pagination and empty results; no automatic bulk download.
- YEL-ATLAS-037 — Historical satellite image comparison (expanded scope): Compare same projection, extent, season and quality flags; display acquisition dates and scale; browse imagery labeled separately from calibrated rasters.
- YEL-ATLAS-057 — Automated geospatial data processing (new ID): Run bounded reproducible subsetting/reprojection/aggregation jobs on supported collections, version parameters and checksums, enforce byte/time quotas and cancellation; no paid cloud execution by default.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## Additional NASA approvals
- YEL-ATLAS-042: dated EPIC Earth viewer and GIBS layers.
- YEL-ATLAS-058: new sensor lifecycle monitor with retirement, continuity and calibration gates.
- YEL-ATLAS-041: historical disaster playback; 31-day FIRMS WMS-Time query limit and permitted archives.
- YEL-ATLAS-044: regional FRP (MW) and sensor-specific confidence analytics, no inferred burned area or damage.

See [NASA capability extensions](../NASA_CAPABILITY_EXTENSIONS.md) for full acceptance criteria and licensing gates.

## EIA approved scope
- ATLAS-047: renewable capacity, deployment, generation and compatible capacity factors.
See [EIA approved capabilities](../EIA_APPROVED_CAPABILITIES.md) for permanent IDs, acceptance criteria, licensing and bulk ingestion gates.

## UN Comtrade owner-approved scope
- YEL-ATLAS-020 — Global Trade Flow Map (Extend).
- YEL-ATLAS-025 — Commodity Trade Corridors (Extend).
- YEL-ATLAS-020 — Customs Procedure Intelligence (Extend).
- YEL-ATLAS-028 — Historical Seaborne Trade Estimates (Extend).
- YEL-ATLAS-028 — Commodity Quantity and Weight Analysis (Extend).
See [approved map](../COMTRADE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Five HTTP 200; four nonempty samples, annual services empty. Country-level evidence only; free access with attribution, no raw external redistribution, no paid fallback or upgrade; runtime quota enforcement and remaining data/rights pending.

## Free API batch 1 owner-approved scope
- YEL-ATLAS-059 — US Customs District Trade Monitor (USITC DataWeb, New).
- YEL-ATLAS-060 — Historical Climate Intelligence Dashboard (NOAA, New).
- YEL-ATLAS-060 — Weather Station Discovery and History (NOAA, Extend).
- YEL-ATLAS-048 — Regional Precipitation Anomalies (NOAA, Extend).
- YEL-ATLAS-060 — Historical Temperature Anomalies (NOAA, Extend).
- YEL-ATLAS-060 — Climate Normals Comparison (NOAA, Extend).
- YEL-ATLAS-045 — Weather-Adjusted Commodity Research (NOAA, Extend).
See [approved map](../FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_1_CAPABILITY_AUDIT.md) for source-specific rights and test limits. Six providers passed bounded verification; USDA missing, deferred until last. No paid access, production activation or quota enforcement claim.

## Free API batch 2 owner-approved scope
- YEL-ATLAS-041 — SAR Change Detection (Copernicus, Extend, P2).
- YEL-ATLAS-037 — Cloud-Masked Optical Imagery and Mosaic Explorer (Copernicus, Extend, P2).
- YEL-ATLAS-057 — Multispectral Index and Data Fusion Lab (Copernicus, Extend, P2).
- YEL-ATLAS-061 — Ocean Color and Coastal Water Intelligence (Copernicus, New, P2).
- YEL-ATLAS-045 — Land Surface Temperature and Heat Stress (Copernicus, Extend, P2).
- YEL-ATLAS-052 — Atmospheric Trace Gas and Aerosol Intelligence (Copernicus, Extend, P2).
- YEL-ATLAS-044 — Burned Area and Fire Recovery Monitor (Copernicus, Extend, P2).
- YEL-ATLAS-062 — Vegetation Productivity and Carbon Uptake Monitor (Copernicus, New, P2).
- YEL-ATLAS-063 — Forest Cover and Forest Change Intelligence (Copernicus, New, P2).
- YEL-ATLAS-049 — Grassland and Land Management Monitor (Copernicus, Extend, P2).
- YEL-ATLAS-049 — Urban Land Cover and Building Density Intelligence (Copernicus, Extend, P2).
- YEL-ATLAS-048 — Evapotranspiration and Surface Heat Flux (Copernicus, Extend, P2).
- YEL-ATLAS-064 — Lake Water Quality and Surface Water Temperature (Copernicus, New, P2).
- YEL-ATLAS-065 — Snow Cover and Ice Phenology (Copernicus, New, P2).
- YEL-ATLAS-056 — Satellite Product Traceability and Quality Explorer (Copernicus, Extend, P2).
- YEL-ATLAS-060 — ERA5 Gridded Climate Reanalysis (Copernicus Climate Data Store (ERA5), Extend, P1).
- YEL-ATLAS-046 — Wind and Solar Resource Climatology (Copernicus Climate Data Store (ERA5), Extend, P2).
- YEL-ATLAS-060 — Weather Extremes and Return-Period Research (Copernicus Climate Data Store (ERA5), Extend, P2).
- YEL-ATLAS-066 — Seasonal Climate Forecast and Hindcast Monitor (Copernicus Climate Data Store (ERA5), New, P2).
- YEL-ATLAS-048 — Hydrological Reanalysis and River Discharge (Copernicus Climate Data Store (ERA5), Extend, P2).
- YEL-ATLAS-048 — GloFAS Flood Probability Monitor (Copernicus GloFAS, Extend, P2).
- YEL-ATLAS-048 — Groundwater Storage and Drought Intelligence (Copernicus Climate Data Store (ERA5), Extend, P2).
- YEL-ATLAS-067 — Ocean, Sea Ice and Glacier Climate Indicators (Copernicus Climate Data Store (ERA5), New, P2).
- YEL-ATLAS-056 — Historical Landsat Archive Explorer (USGS Landsat / M2M, Extend, P2).
- YEL-ATLAS-037 — Landsat Surface Reflectance and Temperature (USGS Landsat / M2M, Extend, P2).
- YEL-ATLAS-049 — Long-Term Land Use Change Analysis (USGS Landsat / M2M, Extend, P2).
- YEL-ATLAS-068 — Historical Aerial Photography Archive (USGS Landsat / M2M, New, P2).
- YEL-ATLAS-069 — Elevation and Terrain Intelligence (USGS Landsat / M2M, New, P2).
- YEL-ATLAS-049 — National Land Cover and Urban Expansion (USGS Landsat / M2M, Extend, P2).
- Related: YEL-ATLAS-058 ↔ YEL-CORE-012 — Imagery Quality, Processing Version and Reprocessing Monitor.
- YEL-ATLAS-047 — Global Electricity Demand and Per-Capita Consumption (Ember electricity data, Extend, P1).
- YEL-ATLAS-047 — Electricity Generation by Fuel and Source (Ember electricity data, Extend, P1).
- YEL-ATLAS-047 — Grid Carbon Intensity and Electricity Mix (Ember electricity data, Extend, P1).
- YEL-ATLAS-053 — Power Sector Emissions by Fuel (Ember electricity data, Extend, P1).
- YEL-ATLAS-070 — Wind and Solar Installed Capacity Tracker (Ember electricity data, New, P2).
- Related: YEL-ATLAS-047 ↔ YEL-MACRO-025 — Electricity Transition and Renewable Penetration Indicators.

See [approved map](../FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_2_CAPABILITY_AUDIT.md) for source rights and bounded evidence. Free-only; no paid fallback or production activation; all dataset rights and runtime gates retained.

## Free API batch 3 owner-approved scope
- YEL-ATLAS-071 — North American Wholesale Electricity Price Dashboard (Grid Status hosted API, New, P1).
- YEL-ATLAS-071 — Day-Ahead versus Real-Time Price Spread Monitor (Grid Status hosted API, Extend, P2).
- YEL-ATLAS-071 — Locational Price Component Decomposition (Grid Status hosted API, Extend, P2).
- YEL-ATLAS-071 — Electricity Market Price Volatility and Negative Price Monitor (Grid Status hosted API, Extend, P2).
- YEL-ATLAS-047 — Regional Power Demand and Forecast Dashboard (Grid Status hosted API, Extend, P2).
- YEL-ATLAS-046 — Renewable Generation and Curtailment Indicators (Grid Status hosted API, Extend, P2).
- YEL-ATLAS-072 — Aggregate Energy Storage Market Indicators (Grid Status hosted API, New, P2).
- YEL-ATLAS-073 — Interregional Electricity Interchange Monitor (Grid Status hosted API, New, P2).
- YEL-ATLAS-074 — Reserve and Ancillary Service Price Research (Grid Status hosted API, New, P2).
- YEL-ATLAS-071 — European Day-Ahead Electricity Prices (ENTSO-E, Extend, P1). Access deferred.
- YEL-ATLAS-071 — European Intraday Market Price Research (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-047 — European Electricity Load and Forecasts (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-046 — European Generation by Technology and Renewable Forecasts (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-073 — Cross-Border Power Flow and Scheduled Exchange Monitor (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-073 — Interconnector Market Capacity and Allocation Research (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-074 — Balancing Energy and Reserve Market Research (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-047 — Historical Aggregate Grid Availability and Adequacy Research (ENTSO-E, Extend, P2). Access deferred.
- YEL-ATLAS-071 — PJM Historical Day-Ahead and Real-Time Price Research (PJM Data Miner, Extend, P2). Access deferred.
- YEL-ATLAS-047 — PJM Aggregate Load and Load Forecast Research (PJM Data Miner, Extend, P2). Access deferred.
- YEL-ATLAS-075 — PJM Capacity Market Auction Intelligence (PJM Data Miner, New, P2). Access deferred.
- YEL-ATLAS-074 — PJM Reserve and Ancillary Market Research (PJM Data Miner, Extend, P2). Access deferred.
- YEL-ATLAS-047 — PJM Generation Mix and Interchange Research (PJM Data Miner, Extend, P2). Access deferred.
- YEL-ATLAS-047 — PJM Historical Aggregate System Condition Research (PJM Data Miner, Extend, P2). Access deferred.

See [approved map](../FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_3_CAPABILITY_AUDIT.md) for provider-specific evidence and rights. No paid access or production activation; PJM raw and derived data internal-only; ENTSO-E and PJM deferred; exact dataset rights and runtime enforcement gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-001 — YEL-ATLAS-001 — Commercial AIS message-family normalization (Extend); Normalize documented commercial position/static families, validity flags, times and units; exclude safety/control/binary payloads and noncommercial assets. Candidate sources: AISStream. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-002 — YEL-ATLAS-003 — Commercial vessel identity history (Extend); Version IMO/MMSI/name/type matches; preserve self-report vs registry and collisions; restrict to commercial assets. Candidate sources: AISStream; Equasis; IMO GISIS. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-003 — YEL-CORE-010 — Class A/B and long-range coverage segmentation (Extend); Report aggregate source/class coverage and missingness by broad region and historical period; no exact receiver maps. Candidate sources: AISStream. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-006 — YEL-ATLAS-008 — Historical vessel observation density and sampling quality (Extend); Compute delayed, aggregated observation density and sampling intervals; distinguish traffic from coverage. Candidate sources: AISStream; MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-007 — YEL-ATLAS-008 — Historical commercial voyage duration distribution (Extend); Use completed historical commercial voyages only, aggregate by market and period; report censored samples. Candidate sources: AISStream; MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-008 — YEL-ATLAS-009 — Reported versus observed destination confidence (Extend); Compare delayed aggregate historical completed trips and self-reported destinations with match uncertainty. Candidate sources: AISStream; MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-009 — YEL-ATLAS-027 — Commercial vessel utilization and idle-time distributions (Extend); Historical fleet-level utilization estimates by class with sample coverage; not real-time individual locations. Candidate sources: AISStream; MarineCadastre; UNCTAD. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: AISStream.
- B4-011 — YEL-ATLAS-076 — Global fisheries effort and gear-mix intelligence (New); Aggregate apparent effort hours by jurisdiction, gear, flag and period; distinguish modeled effort from catches and revenue. Candidate sources: Global Fishing Watch; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-012 — YEL-ATLAS-042 — Ocean activity density and regional time series (Extend); Aggregate historical vessel presence and activity by broad region; preserve resolution, coverage and version; no individual tracks. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-014 — YEL-ATLAS-003 — Fishing-fleet identity and registry reconciliation (Extend); Match publicly documented commercial fleet identity/ownership at corporate or aggregate level; distinguish registered from beneficial ownership. Candidate sources: Global Fishing Watch; Equasis; IMO GISIS. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-015 — YEL-ATLAS-017 — Historical fisheries port-visit statistics (Extend); Historical grouped port visit estimates with definitions and confidence; separate from catch landings. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-016 — YEL-ATLAS-076 — Historical apparent fishing event aggregation (Extend); Aggregate model event duration and count by gear and region; do not infer precise catch, conduct or individual vessel intent. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-017 — YEL-ATLAS-077 — Marine protected-area fishing pressure indicators (New); Historical coarse-area pressure statistics with legal zone version and model uncertainty; not proof of violation. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-018 — YEL-CORE-010 — Marine observational coverage and model disagreement (Extend); Compare aggregate AIS and independent satellite-derived detection coverage by period; exclude individual unbroadcast vessel detection or tracking. Candidate sources: Global Fishing Watch; MarineCadastre; Copernicus. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-020 — YEL-ATLAS-042 — Fisheries region-report and tile aggregation controls (Extend); Permit only licensed coarse aggregated historical reports/tiles; bound area, time, rows and request count; no raw export. Candidate sources: Global Fishing Watch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-022 — YEL-ATLAS-076 — Fishery observation versus reported production calibration (Extend); Compare historical effort with official landings/capture output; quantify lag, classification error and missingness. Candidate sources: Global Fishing Watch; FAO Fishery and Aquaculture Statistics; NOAA Fisheries Commercial Landings. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: Global Fishing Watch.
- B4-023 — YEL-ATLAS-002 — Commercial aviation state-vector normalization (Extend); Document commercial-only observed state schema, timestamps, units, position source and confidence; no live provider use absent written permission. Candidate sources: OpenSky. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: OpenSky.
- B4-024 — YEL-ATLAS-033 — Historical commercial flight-route reconstruction quality (Extend); Compare historical aggregated route counts, inferred endpoints and coverage; no tracking of private aircraft or individual persons. Candidate sources: OpenSky; BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: OpenSky.
- B4-025 — YEL-ATLAS-029 — Commercial carrier and airport code history (Extend); Resolve reporting vs operating carriers, airport identifiers and code changes using public references; retain temporal provenance. Candidate sources: BTS; Eurostat; FAA Operations and Performance Data. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-026 — YEL-ATLAS-078 — Aviation route network and connectivity indices (New); Measure published historical airport-pair services, network concentration and connectivity using aggregate public traffic statistics. Candidate sources: BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-027 — YEL-ATLAS-079 — Airline capacity and passenger load-factor analytics (New); Use reported seats and passenger/seat-distance units, differentiate available seat miles and revenue passenger miles. Candidate sources: BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-028 — YEL-ATLAS-080 — Airline punctuality, cancellation and disruption trends (New); Aggregate published delays, cancellations, diversions and cause categories by carrier/airport and month; avoid individual flight tracing. Candidate sources: BTS; FAA Operations and Performance Data. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-030 — YEL-ATLAS-036 — Airline fuel consumption and price analytics (Extend); Compare reported carrier/industry fuel quantities and cost with energy prices; distinguish actual from modeled demand. Candidate sources: BTS; EIA. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-031 — YEL-ATLAS-034 — Air freight volume and capacity dashboard (Extend); Report freight/mail mass, cargo capacity where available and freight ton-distance; not inferred solely from flight frequency. Candidate sources: BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-032 — YEL-ATLAS-035 — Airport passenger volume and origin-destination demand (Extend); Distinguish enplanements, passenger journeys, connections and true origin-destination where sampled; flag scope. Candidate sources: BTS; Eurostat. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-034 — YEL-ATLAS-033 — Aviation schedule versus realized traffic reconciliation (Extend); Use authorized public aggregate scheduled/performed departures; distinguish cancellations and missing observations. Candidate sources: BTS; FAA Operations and Performance Data. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-035 — YEL-ATLAS-080 — Airport historical delay and taxi-time benchmarking (Extend); Use finalized public FAA aggregate operations and delay tables; report airport, month, methodology and revisions. Candidate sources: FAA Operations and Performance Data; BTS. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-036 — YEL-ATLAS-035 — Aviation tourism and services-trade bridge (Extend); Align official passenger volumes, tourism counts and travel-services receipts; avoid equating transit passengers with visitors. Candidate sources: BTS; Eurostat; BEA travel and tourism; UN Comtrade; WTO. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-037 — YEL-ATLAS-019 — Port and waterway commodity throughput intelligence (Extend); Compare reported tonnage and commodity classifications with source-defined port and waterway boundaries; distinguish domestic/foreign. Candidate sources: USACE; BTS. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-038 — YEL-ATLAS-019 — Container throughput and loaded-empty mix (Extend); Preserve TEU versus container counts and loaded/empty categories, revisions and period. Candidate sources: BTS. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-039 — YEL-ATLAS-021 — Port capacity and productivity benchmark (Extend); Compare authorized reported capacity and throughput, annual coverage and definitions; no inference of facility vulnerabilities. Candidate sources: BTS; USACE. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-040 — YEL-ATLAS-081 — Liner shipping connectivity and bilateral service indices (New); Compare published country/port connectivity indices and bilateral service metrics, with vintages and methodology; no live route optimization. Candidate sources: UNCTAD. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-041 — YEL-ATLAS-011 — Merchant fleet structure and fleet renewal trends (Extend); Use public aggregate fleet tonnage, age and class by flag/ownership country; distinguish beneficial ownership estimates from registries. Candidate sources: UNCTAD. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-043 — YEL-MACRO-048 — Historical port-activity nowcast calibration (Extend); Compare licensed historical port-call estimates with official reported cargo and seasonal baselines; quantify errors. Candidate sources: PortWatch; BTS; USACE. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: PortWatch.
- B4-044 — YEL-ATLAS-008 — Historical US commercial vessel activity archive (Extend); Use permitted MarineCadastre sample data, year-specific metadata, historical aggregation and bounded file budgets; no bulk download by default. Candidate sources: MarineCadastre. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-050 — YEL-ATLAS-045 — Weather-adjusted maritime and aviation activity (Extend); Compare historical regional weather with aggregate port/airport activity, seasonality and confounders; no causal assertion. Candidate sources: NOAA; Copernicus Climate Data Store (ERA5); BTS; USACE. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-051 — YEL-ATLAS-082 — Shipping and aviation emissions intensity estimates (New); Use reported activity and published emission factors, with boundary, fuel, assumptions and confidence intervals. Candidate sources: BTS; EIA; UNCTAD. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-054 — YEL-ATLAS-028 — Energy commodity transport and inventory triangulation (Extend); Reconcile aggregate historical transport indicators with published inventories and trade; no exact cargo or individual vessel claims. Candidate sources: EIA; UN Comtrade; USACE; PortWatch. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified. Restricted/deferred sources: PortWatch.
- B4-055 — YEL-ATLAS-054 — Seafood climate and supply scenario explorer (Extend); Combine historical ocean temperature and official fisheries production, lag and seasonality; quantify uncertainty and avoid exact fishing-location predictions. Candidate sources: NASA GHRSST MUR; FAO Fishery and Aquaculture Statistics; NOAA Fisheries Commercial Landings. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-057 — YEL-ATLAS-043 — Corporate carrier and infrastructure relationship graph (Extend); Use disclosed corporate operators, public facilities and contracts; evidence dates and confidence; no personal tracking. Candidate sources: SEC EDGAR; BTS; USACE; GLEIF. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
Explicit VIIRS Black Marble, weather, infrastructure, drought and electricity mix source candidates; no new live tracking or critical infrastructure operational data. Preserve original Sentinel and Landsat scope.
