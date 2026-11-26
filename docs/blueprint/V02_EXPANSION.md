# Blueprint v0.2 — approved-for-documentation expansion proposals

All 53 requested proposals mapped exactly once; 34 distinct requirements get new permanent IDs; 19 extend existing IDs. All 359 original feature rows retained unchanged. No implementation or deployment implied. Related requirements are linked by dependency rather than duplicated. New IDs follow existing module sequences; DIGITAL is a new module. Existing requirement statuses unchanged. Priorities P0 infrastructure, P2 analytical expansion, P3 digital assets are proposed sequencing, not owner approval to purchase data.

## Liquidity intelligence

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| Systemic financial stress monitor | YEL-MACRO-020 | Extend existing | YEL-MACRO-019, YEL-DEALS-025 | OFR Financial Stress Index; FRED | Display dated index and components, methodology and revisions; no calibrated crisis probability. |
| Repo market monitor | YEL-MACRO-039 | New | YEL-MACRO-007, YEL-MACRO-008 | New York Fed Markets API; OFR Short-term Funding Monitor | Show SOFR, repo volumes and reverse repo series with frequency, dates and units. |
| Primary dealer positioning | YEL-MACRO-040 | New | YEL-MACRO-007, YEL-CORE-008 | New York Fed Markets API; OFR Short-term Funding Monitor | Show reported aggregate positions and changes; identify reporting lag and avoid inferring individual dealer holdings. |
| Central bank liquidity analysis | YEL-MACRO-007 | Extend existing | YEL-MACRO-032, YEL-MACRO-017 | FRED; ECB; BIS; New York Fed Markets API | Track balance sheets, reserves and facilities in local units; label policy definitions and release dates. |
| Banking stress-test comparison | YEL-RISK-022 | New | YEL-INTEL-026, YEL-RISK-005 | Federal Reserve Stress Tests; FDIC; FFIEC | Compare published bank results by scenario and year; distinguish official results from Yelsky estimates. |
| Credit cycle dashboard | YEL-MACRO-041 | New | YEL-MACRO-027, YEL-DEALS-025, YEL-INTEL-026 | FRED; BIS; OFR Financial Stress Index | Compare credit growth, lending standards, spreads and defaults; label lag and cycle rules. |
| Funding market stress alerts | YEL-TERMINAL-050 | Extend existing | YEL-BRAIN-020, YEL-MACRO-020, YEL-UI-019 | OFR Short-term Funding Monitor; New York Fed Markets API | Configure source-dated thresholds, deduplicate and suppress stale alerts; server scheduling required before claiming background delivery. |

## Corporate intelligence

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| Corporate legal entity resolution | YEL-CORE-001 | Extend existing | YEL-CORE-005, YEL-BRAIN-001 | GLEIF; OpenFIGI; Companies House; Wikidata | Resolve aliases with jurisdiction and IDs; ambiguous matches require review; never merge by name alone. |
| International corporate registry search | YEL-CORE-016 | New | YEL-CORE-001, YEL-CORE-014 | Companies House; OpenCorporates; GLEIF; official local registers | Search permitted registry fields; show jurisdiction, registration status, provenance, coverage and license. |
| Common shareholder graph | YEL-EQUITY-032 | New | YEL-EQUITY-002, YEL-EQUITY-005, YEL-BRAIN-001 | SEC Form 13F; SEC N-PORT via SEC bulk | Show common disclosed owners and reporting dates; distinguish shares from manager discretion and aggregate duplicates correctly. |
| Overlapping directorships | YEL-EQUITY-033 | New | YEL-EQUITY-015, YEL-EQUITY-016, YEL-BRAIN-001 | SEC EDGAR; Companies House | Join verified public professional roles using effective dates and evidence; exclude private personal data. |
| Historical corporate control graph | YEL-EQUITY-034 | New | YEL-EQUITY-018, YEL-EXPOSURE-017, YEL-CORE-001 | GLEIF; SEC EDGAR; Companies House; OpenCorporates | Distinguish legal control, ownership and operating relationships; retain dates, sources and unknown percentages. |
| Fund portfolio overlap analysis | YEL-EQUITY-035 | New | YEL-EQUITY-002, YEL-EQUITY-005, YEL-RISK-021 | SEC Form 13F; SEC N-PORT via SEC bulk; issuer fund disclosures | Match securities as of common reporting dates; show weighted overlap, cash/unknown coverage and scope. |
| Entity sanctions screening | YEL-MACRO-023 | Extend existing | YEL-ATLAS-015, YEL-CORE-001 | OFAC; OpenSanctions | Compare official list versions with entity identifiers and jurisdiction; candidate matches require human review, no legal clearance claim. |

## Economic exposure

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| Global input-output model | YEL-EXPOSURE-026 | New | YEL-MACRO-038, YEL-MACRO-012, YEL-CORE-008 | OECD ICIO; BEA Input-Output Accounts | Validate sector-country matrices and units; solve Leontief demand model with versioned coefficients, assumptions and uncertainty. |
| Industry dependency matrix | YEL-EXPOSURE-027 | New | YEL-MACRO-038, YEL-EXPOSURE-007 | BEA Input-Output Accounts; OECD ICIO | Display direct and indirect industry requirements; disclose sector mappings and missing entries, never equate industry data to named suppliers. |
| Economic shock transmission | YEL-EXPOSURE-016 | Extend existing | YEL-RISK-018, YEL-BRAIN-015, YEL-MACRO-038 | OECD ICIO; BEA Input-Output Accounts; FRED | Run explicit demand shocks and separately specified cost/supply scenarios; report assumptions and affected industries without causal certainty. |
| Trade value-added analysis | YEL-MACRO-042 | New | YEL-MACRO-012, YEL-CORE-008 | OECD TiVA | Show domestic/foreign value-added shares by industry and trade partner with year and revision; not gross exports. |
| Tariff impact simulator | YEL-EXPOSURE-028 | New | YEL-MACRO-024, YEL-RISK-018 | USITC DataWeb; World Bank WITS; WTO; UN Comtrade | Map HS codes, tariff dates and origin; scenario pass-through and volume assumptions are editable; no legal tariff determination. |
| Import dependency scoring | YEL-MACRO-043 | New | YEL-MACRO-012, YEL-MACRO-037 | UN Comtrade; World Bank WITS; USITC DataWeb | Define imports relative to consumption or another disclosed denominator; show coverage and avoid ranking when denominator missing. |
| Export concentration scoring | YEL-MACRO-044 | New | YEL-MACRO-012, YEL-MACRO-037 | UN Comtrade; USITC DataWeb | Calculate partner/product HHI with explicit denominator and residual; show year and classification. |
| Indirect commodity exposure | YEL-EXPOSURE-011 | Extend existing | YEL-EXPOSURE-004, YEL-EXPOSURE-016, YEL-MACRO-038 | OECD ICIO; BEA Input-Output Accounts; USGS Mineral Commodity Summaries | Model indirect inputs by tier and industry; label proxy versus sourced company relationship and avoid double counting. |

## Industrial intelligence

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| Critical mineral dependency | YEL-EXPOSURE-029 | New | YEL-EXPOSURE-011, YEL-MACRO-025 | USGS Mineral Commodity Summaries; UN Comtrade | Map mineral supply concentration, import reliance and disclosed company usage; show reporting year and proxy confidence. |
| Electricity demand monitor | YEL-INTEL-028 | Extend existing | YEL-MACRO-025, YEL-ATLAS-040 | EIA Hourly Electric Grid Monitor; ENTSO-E | Display demand, generation and load by region with timezone, units, gaps and revisions; no claim of firm-level consumption. |
| Industrial production proxy | YEL-MACRO-045 | New | YEL-MACRO-016, YEL-ATLAS-038, YEL-INTEL-028 | FRED; EIA Hourly Electric Grid Monitor; NASA Earthdata | Build validated proxy from dated industrial production, electricity and lights; publish weights and error versus observed output. |
| Automotive recall monitor | YEL-INTEL-022 | Extend existing | YEL-TERMINAL-008, YEL-CORE-001 | NHTSA Recalls and Investigations | Track campaign, make/model/year and remedy; deduplicate updates, separate recalls from investigations. |
| Manufacturer and brand intelligence | YEL-EQUITY-036 | New | YEL-CORE-001, YEL-TERMINAL-007 | NHTSA vPIC; SEC EDGAR; Wikidata | Map brands and manufacturers with jurisdiction and dates; distinguish brand owner, manufacturer and distributor. |
| Regional workforce monitor | YEL-EQUITY-017 | Extend existing | YEL-MACRO-006, YEL-EXPOSURE-009 | Census LEHD; BLS QCEW; issuer filings | Show aggregate jobs, establishments and public workforce disclosures; preserve suppression and geographic definitions. |
| Regional wage pressure | YEL-MACRO-046 | New | YEL-MACRO-006, YEL-EXPOSURE-009 | BLS QCEW; Census LEHD; BLS | Compare wage growth by geography and industry with seasonal/frequency caveats; never infer individual wages. |

## Atlas intelligence

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| Satellite fire detection | YEL-ATLAS-044 | New | YEL-ATLAS-037, YEL-ATLAS-041 | NASA FIRMS | Map aggregated thermal anomalies with sensor time, confidence and resolution; no fire confirmation from one pixel. |
| Natural disaster event monitor | YEL-INTEL-029 | Extend existing | YEL-ATLAS-041, YEL-BRAIN-020 | GDACS; USGS Earthquake API; FEMA; NOAA | Deduplicate dated events and severity revisions; show source, hazard type and coverage. |
| Corporate regional exposure analysis | YEL-EXPOSURE-009 | Extend existing | YEL-ATLAS-043, YEL-TERMINAL-006, YEL-EQUITY-029 | SEC EDGAR; official facility records; Census LEHD | Link disclosed facilities and regional revenue to aggregate hazards; separate location presence from actual loss. |
| Weather-adjusted economic activity | YEL-ATLAS-045 | New | YEL-ATLAS-039, YEL-MACRO-038 | NOAA; Open-Meteo; EIA Hourly Electric Grid Monitor | Fit documented weather-adjustment model; compare out-of-sample performance and show actual versus adjusted series. |
| European electricity monitor | YEL-INTEL-028 | Extend existing | YEL-MACRO-025, YEL-ATLAS-040 | ENTSO-E | Display European load, generation, prices where permitted and cross-border flows; account for bidding zones and DST. |

## Research intelligence

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| International patent discovery | YEL-INTEL-019 | Extend existing | YEL-TERMINAL-011, YEL-EQUITY-027 | EPO OPS; USPTO | Search patent families and applicants across jurisdictions; distinguish filing, publication and grant, avoid counting duplicate family members. |
| Patent technology classification | YEL-INTEL-032 | New | YEL-INTEL-019, YEL-CORE-001 | EPO OPS; USPTO | Map CPC/IPC classifications and patent families to technology themes; store version and unknown class. |
| Scientific innovation graph | YEL-INTEL-033 | New | YEL-BRAIN-001, YEL-INTEL-019 | OpenAlex; EPO OPS | Connect public research works, institutions and patent evidence; affiliation is not proof of commercial partnership. |
| Research collaboration mapping | YEL-INTEL-034 | New | YEL-BRAIN-001, YEL-EQUITY-016 | OpenAlex | Aggregate coauthorship and institutional affiliations with dates; no private person profiles or invented partnership claims. |
| Corporate litigation monitor | YEL-EQUITY-028 | Extend existing | YEL-INTEL-014, YEL-BRAIN-020 | CourtListener; SEC EDGAR | Track public cases and filings with identifiers, parties, procedural status and date; distinguish allegations from findings. |
| Legal event timeline | YEL-INTEL-014 | Extend existing | YEL-EQUITY-028, YEL-TERMINAL-013 | CourtListener; SEC EDGAR | Order sourced docket events, opinions and material disclosures; highlight incomplete docket coverage. |

## Digital assets

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| Cryptocurrency market dashboard | YEL-DIGITAL-001 | New | YEL-CORE-003, YEL-CORE-006, YEL-TERMINAL-032 | CoinGecko; permitted exchange or on-chain sources | Show dated prices, volume and capitalization with source, venue, currency and token identifier; no free commercial feed assumption. |
| Stablecoin supply monitor | YEL-DIGITAL-002 | New | YEL-CORE-008, YEL-CORE-010 | DefiLlama; public chain data | Reconcile circulating supply across chains; distinguish bridged assets, issuer mint/burn and valuation. |
| DeFi liquidity dashboard | YEL-DIGITAL-003 | New | YEL-CORE-008, YEL-RISK-021 | DefiLlama; public chain data | Show TVL and liquidity by chain/protocol with units, timestamp and duplicate counting policy; no custody or trading. |
| Protocol revenue analytics | YEL-DIGITAL-004 | New | YEL-CORE-008, YEL-CORE-010 | DefiLlama; public chain data | Separate fees, protocol revenue and tokenholder distributions; show methodology and coverage. |
| Digital asset market concentration | YEL-DIGITAL-005 | New | YEL-RISK-021, YEL-CORE-010 | CoinGecko; DefiLlama | Compute market-cap or volume HHI for stated universe; exclude double-counted wrapped tokens or disclose treatment. |

## Infrastructure

| Proposal | Permanent ID | Disposition | Dependencies | Candidate data | Acceptance criteria |
|---|---|---|---|---|---|
| API entitlement scanner | YEL-CORE-017 | New | YEL-CORE-009, YEL-CORE-011 | Existing SEC/FRED/Massive/FMP/Finnhub integrations; provider documentation | Run allowlisted low-cost probes, redact credentials, classify denied/rate-limited/unconfigured and never auto-upgrade. |
| Provider request budgeting | YEL-CORE-018 | New | YEL-CORE-011, YEL-CORE-009 | Provider documentation; existing bounded FMP client | Enforce per-endpoint quotas and cost ceiling, caching and backoff; stop on budget exhaustion; no paid calls by default. |
| Automatic source fallback | YEL-CORE-019 | New | YEL-CORE-009, YEL-CORE-010, YEL-CORE-011 | Approved source registry | Fall back only to equivalent licensed data with compatible currency, units, dates and definitions; preserve origin and disclose switch. |
| Provider coverage comparison | YEL-CORE-010 | Extend existing | YEL-CORE-009, YEL-CORE-011 | Provider manifests; approved source registry | Compare instrument and field coverage, freshness and missingness by provider; never claim live health from connector existence. |
| Dataset revision comparison | YEL-CORE-012 | Extend existing | YEL-CORE-008, YEL-MACRO-036 | ALFRED; SEC EDGAR; provider revision histories | Compare immutable source versions with publish timestamps; preserve as-of results and distinguish corrections from new observations. |
| Source licensing registry | YEL-CORE-009 | Extend existing | YEL-CORE-011 | Provider terms and source documentation | Record license, access, display, redistribution, attribution, retention and commercial rights separately; deny unreviewed publishing. |
| Feature parity validation | YEL-UI-021 | New | YEL-UI-002, YEL-UI-006, YEL-UI-018, YEL-UI-020 | Existing dashboard, navigation code and browser tests | Inventory all 13 routes and 11 terminal tabs plus controls, exports and local/private state; keep legacy accessible until tests prove parity. |
| Cross-panel data inspector | YEL-UI-022 | New | YEL-UI-005, YEL-CORE-009, YEL-CORE-008 | Internal data/evidence manifests | Inspect source, timestamp, methodology, units, revision and permission from any linked panel; preserve selected entity context. |

## Common acceptance gates
All modules share entity IDs, source provenance, observed/published timestamps, versioned deterministic calculations, missing-data treatment and a read-only AI tool interface. Every output exposes confidence, coverage and source; estimates clearly labeled. Add unit/fixture tests and source checks before calling a feature implemented. Preserve legacy routes, local keys and private owner isolation; run browser parity tests before replacing any workspace. No autonomous trading, personal tracking or unsupported investment predictions. Proposed logical additions (not migrations): dataset entitlements, request budgets, provider coverage snapshots, industry-country input-output matrices, trade value-added observations, hazard events, patent families, research works, chain/token/protocol identities and digital asset observations; map to existing entities, observations and sources before new tables.
