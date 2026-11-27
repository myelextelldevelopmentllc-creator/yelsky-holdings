# YELSKY | Master Development Blueprint v0.3
26 November 2026 • Owner-approved direction • v0.3 documentation review • prior baselines retained

## Vision
A global interconnected financial intelligence operating system. Include all discoverable publicly listed securities without artificial numerical or geographic caps, historical and delisted securities, multiple share classes and cross-listings. Target 190+ economies where reliable data exists. Free/public/open-source first; no promise of complete free coverage or unrestricted redistribution. No autonomous trading. Every module shares identity, evidence, analytical tools and AI.

## Architecture
Connectors → immutable raw records → validation and normalization → canonical entity registry and financial/economic/geospatial stores → knowledge graph → deterministic analytics → controlled AI tool API → linked terminal workspaces. Preserve the existing Python/SQLite/HTML/JS/Cloudflare implementation. Proposed future stack: Python, FastAPI, PostgreSQL/PostGIS, DuckDB/Parquet, Polars, pgvector, React/TypeScript, Dockview, AG Grid Community, ECharts, Lightweight Charts, Cytoscape.js, Sigma.js, MapLibre/deck.gl, Monaco, Zustand; optional Neo4j, Tauri, Valkey. No framework migration until benchmarked and approved.

## Quantitative methodology
Score = sum of normalized nonnegative weights times 0–100 peer percentiles. Quality example: ROIC 30%, FCF consistency 25%, margin stability 20%, leverage 15%, earnings quality 10%. Invert adverse metrics; specify peer group, missing-data policy, winsorization and minimum coverage. Preserve strategy versions, dates, exclusions and scores. Scores prioritize research, not predicted returns. Backtests include fees, corporate actions, publication lag, historical universe and delistings.

## Global macro
Separate configurable economic strength, sovereign, currency and recession scores. Example weights: growth 20%, monetary stability 15%, fiscal sustainability 15%, external position 10%, institutions 10%, labor 10%, demographics 10%, competitiveness 10%. Preserve economic vintages, currencies and reporting conventions; link macro shocks to sector and company exposures without automatically excluding weak economies.

## Knowledge graph and corporate exposure
Typed directed edges, valid-from/to, publication and observation dates, evidence, confidence. Bloomberg SPLC-inspired layout: suppliers left, focal issuer center, customers right, competitors below. Chart/table, expandable multi-tier groups, date selector, quantified exposure sort, filters and export. Node color uses user-selected metric (sales surprise, revenue growth, risk, quality, stock performance); unknown is neutral. Edge thickness reflects disclosed or explicitly estimated magnitude, never fabricated. Supplier dependence = sales to focal firm / supplier revenue; focal cost exposure = qualifying purchases / relevant focal cost category (COGS/CAPEX/SG&A/R&D). Equity graph expands indices, holders, analysts, competitors, board, public executive roles, lenders, subsidiaries and physical assets. GM is illustrative, not verified relationship data.

## Atlas
Permitted commercial AIS and ADS-B, timestamps, reported versus estimated positions and coverage gaps. PortWatch and official port statistics; cargo classes and quantity ranges inferred from vessel class, draught, terminal activity and trade data, never represented as exact manifest data. Distinguish flag, registered owner, operator, manager, charterer and beneficial owner. No claims of complete ocean coverage or free continuous 30 cm imagery. Sentinel-1/2, VIIRS, weather and aggregate trade indicators. Privacy and safety controls for transport and personal data.

## AI
Brain orchestrates tool-based research in every workspace. Local open-weight models via Ollama where practical; FinBERT, sentence-transformers, LangGraph or PydanticAI are candidates. Specialized agents share models as appropriate. Tools retrieve data, execute deterministic DCF, screens, regressions, scenarios, backtests and risk, search filings and generate reports. Cite evidence, assumptions, uncertainty and counterarguments; read-only by default, sandbox code, enforce permissions, validate outputs, resist source-document prompt injection and audit model/tool versions. No autonomous trades.

## Interface
Original navy/black/muted gold: #090E15 background, #17283D panels, #203D60 navigation, #D7BD88 data, #39B878 positive, #E15B64 negative, #8C9CAF neutral, #E2E8F0 text. IBM Plex Mono/Sans proposed. Dense compact tables, square corners, linked dockable panels, keyboard navigation, multi-monitor/ultrawide, accessibility and retain light mode until reviewed. Homepage markets, macro/commodities, global map, quant signals, intelligence feed and AI. Commands GM US EQUITY FA/SPLC/EQNET, WORLD MACRO, ATLAS OIL/AIR, EQS, PORT, NEWS, AI, HELP. Original four user-supplied Bloomberg screenshots remain outside Git until rights review; see references.

## Governance
Validate source access, terms, rate limits, redistribution and attribution. Secrets management, least privilege, owner isolation, backups and audit logs. Unknown stays unknown. Preserve existing research integrity, no-trade state and decision journal; no unsupported performance claims. Tests cover identifier collisions, ingestion idempotency, units, calculations, historical vintages, graph direction, access controls, UI and AI grounding.

## Roadmap and control
See [migration plan](MIGRATION_PLAN.md), [audit](REPOSITORY_AUDIT.md), [feature registry](FEATURE_REGISTRY.csv), [data sources](DATA_SOURCE_REGISTRY.csv), [schema](DATABASE_SCHEMA.md) and [decision record](decisions/ADR-001.md). Existing [release backlog](../RELEASE_BACKLOG.md), [terminal feature map](../terminal-feature-map.md), [user guide](../AI_USER_GUIDE.md) and [operations](../operations.md) remain authoritative for actual shipped behavior. Once reviewed and merged, this blueprint is the proposed scope baseline; never silently replace earlier requirements. Permanent IDs; feature additions, ADRs, acceptance criteria, tests and changelog in every relevant PR. Markdown/CSV authoritative; PDF/XLSX snapshots. 

## v0.2 expansion
The owner requested documentation of 53 proposals. See [expansion specifications](V02_EXPANSION.md), [proposal-to-ID mapping](V02_PROPOSAL_MAP.csv) and [source access gates](V02_SOURCE_GATES.md). 34 new IDs, 19 extensions, 393 total permanent IDs. Add liquidity intelligence, international corporate registry/ownership analytics, economic input-output and tariff models, industrial and regional intelligence, disaster/weather analysis, research and patent networks, digital asset analytics, API control and feature parity. All remain subject to source rights, deterministic methods and shared graph/Brain architecture. Digital assets are research only; no broker, wallet or trade execution. Prioritize non-destructive feature parity and core identity/provider governance before expansion.

## v0.3 implementation readiness
Owner approved recent proposals. Preserve all 393 previous feature records; add five distinct UI requirements (398 total). Add eight source/access candidates (125 total), map all source rows to credential/access records and all IDs to candidate source pools. See [approved scope](V03_APPROVED_SCOPE.md), [credentials](API_CREDENTIAL_REGISTRY.md), [coverage matrix](FEATURE_SOURCE_COVERAGE.csv), [implementation plan](IMPLEMENTATION_PLAN_V03.md). Exact feature-to-endpoint validation remains a release gate; no real credentials in Git, no paid or production actions. First implementation PR is feature parity and navigation foundation; keep legacy until tested. Existing v0.2 specs remain binding.

## Implementation preparation — PR A
The 398 feature IDs remain unchanged. Candidate source registry grows to 127 with Landsat and PatentsView; exact endpoint validation still required. [Legacy preservation contract and audit](LEGACY_PARITY_AUDIT.md) record static baseline and test gates. No production application or deployment changes; implementation status remains unchanged until verified.

## Global monitoring expansion — proposed
Add 7 distinct IDs and 9 existing-ID extensions, plus 27 source/dataset access entries. Total 405 feature IDs, 154 sources, 54 named credential/contact references. See [global monitoring plan](GLOBAL_MONITORING_PLAN.md) for weather, electricity, commodity, trade and risk index scope, source gates and implementation schedule. Keep all prior requirements and statuses unchanged; no source or feature declared implemented by this update.

## NASA expansion and permanent capability audit
Owner approved 23 proposals; 13 new permanent IDs and 10 extension mappings, 418 total IDs. 20 additional NASA source/dataset entries, 174 total, reusing existing credential references (54 total). See [NASA capability plan](NASA_CAPABILITY_PLAN.md), [proposal map](NASA_PROPOSAL_MAP.csv), [capability inventory](NASA_CAPABILITY_INVENTORY.csv), and [mandatory provider audit policy](PROVIDER_CAPABILITY_AUDIT.md). All prior requirements and statuses preserved; implementation, rights and access verification pending.

## Additional NASA approvals
Eight approved capabilities mapped to three new IDs and five existing-ID extensions; 421 permanent IDs, 178 source entries and 54 credential/contact references. See [NASA capability extensions](NASA_CAPABILITY_EXTENSIONS.md) and [proposal map](NASA_ADDITIONAL_PROPOSAL_MAP.csv). All prior requirements and statuses preserved; endpoint rights and implementation pending.

## EIA approved capabilities
All 12 owner-approved proposals mapped to three new IDs and nine existing-ID extension mappings; 424 permanent features, 184 source entries, 54 credential/contact references. See [EIA approved capabilities](EIA_APPROVED_CAPABILITIES.md) and [proposal map](EIA_APPROVED_PROPOSAL_MAP.csv). Bulk/API ingestion and rights/acceptance gates documented; no implementation claims.

## BEA approved scope
22 approved capabilities: 8 new permanent IDs, 14 existing-ID extensions; 432 total features, 205 source records and 54 credential/contact references. [Implementation specifications](BEA_APPROVED_CAPABILITIES.md) and [approved map](BEA_APPROVED_PROPOSAL_MAP.csv). 13 catalog names and one NIPA sample passed; metadata discovery stopped on HTTP 503; leaf verification and runtime pending. No new keys, paid access or deployment.

## OpenFIGI owner-approved scope
22 owner-approved capabilities: 4 new permanent IDs, 18 extensions; 436 features, 205 source records, 54 credential/contact references. [Approved specification](OPENFIGI_APPROVED_CAPABILITIES.md) and [approved map](OPENFIGI_APPROVED_PROPOSAL_MAP.csv). Existing source/key reused; no paid access or production activation. PR #43 merged; older PR #42 overlaps and should not be merged separately. Live audit result unavailable.

## Companies House owner-approved scope
Owner approved all 36 Companies House capabilities on 2026-11-26 ET: five new permanent IDs, 31 existing/new-ID scope extensions; 441 features, 210 source/access rows, 55 distinct credential/contact references. [Approved specifications](COMPANIES_HOUSE_APPROVED_CAPABILITIES.md) and [proposal map](COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv). REST run 45939207721: nine HTTP 200 responses incl document metadata; one PSC statements sample HTTP 404. Owner reports both keys configured; streaming companies connection authenticated; other feeds and event handling unverified. No substantial application coding, deployment or paid access.

## Streaming credential evidence — 2026-11-26 ET
Streaming run [45939595228](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45939595228), job 140310601111, independently inspected: GET /companies returned HTTP 200; credential accepted. No event payload read, stored or logged. Other eight endpoints, event schema, catch-up and long-running behavior unverified. No production activation.

## EDINET owner-approved scope and evidence
Owner approved all 29 EDINET capabilities on 2026-11-27 ET: four new permanent IDs and 25 extensions, 445 features, 212 source/access records, 55 distinct credential/contact references. [Approved specifications](EDINET_APPROVED_CAPABILITIES.md) and [proposal map](EDINET_APPROVED_PROPOSAL_MAP.csv). Existing EDINET_API_KEY reused; two keyless reference source rows added. Independently inspected run 45942026150: six HTTP 200 responses; both list modes returned 333 records on 2026-11-25 JST; document types 1, 2, 3, 5 container checks passed; type 4 no eligible fixture, untested. No application coding, paid access or deployment.

## Open DART owner-approved scope and evidence
Owner approved all 45 Open DART capabilities on 2026-11-27 ET: four new permanent IDs and 41 extensions; 449 features, 214 source/access records, 55 distinct credential/contact references. [Approved specifications](OPEN_DART_APPROVED_CAPABILITIES.md) and [proposal map](OPEN_DART_APPROVED_PROPOSAL_MAP.csv). Existing DART_API_KEY reused; two bulk-download candidate source rows added. Independently inspected run 45944282686: eight HTTP 200 responses, seven JSON application status 000 and corporate-code ZIP container passed. Full leaf schemas, Korean-host parity, bulk access and contents unverified. No substantial application coding, paid access or deployment.

## FINRA owner-approved scope and evidence
Owner approved all 33 FINRA capabilities on 2026-11-27 ET: seven new permanent IDs and 26 extensions; 456 features, 214 source/access records, 55 distinct credential/contact references (counts subject to final registry validation). [Approved specifications](FINRA_APPROVED_CAPABILITIES.md) and [proposal map](FINRA_APPROVED_PROPOSAL_MAP.csv). Run 46003156214 attempt 2, job 140552773809: seven HTTP 200; OAuth, metadata and five bounded public datasets passed. Both existing FINRA credential references reused. Noncommercial authorized research only; no paid fallback or upgrade; proposed 1 GB/month project budget below 10 GB provider cap, runtime metering pending. Commercial/public distribution and competing product activation blocked pending rights review. No substantial application coding or deployment.

## Owner-approved conditional licensing — 2026-11-27
See [provider licensing decisions](PROVIDER_LICENSING_DECISIONS.md). OpenCorporates qualifying free share-alike application may be pursued; provider eligibility and database boundary pending. OpenSanctions keyless noncommercial bulk/Yente route approved for planning; hosted key deferred unless eligibility established. UN Comtrade free tier remains approved. No paid access, blanket relicensing, publication, production ingestion or new feature IDs authorized by this decision.


## UN Comtrade owner-approved scope
Owner approved all 36 UN Comtrade capabilities on 2026-11-27 ET: five new permanent IDs and 31 extensions; 461 features, 214 sources/access records, 55 distinct credential/contact references (subject to final registry validation). [Approved specifications](COMTRADE_APPROVED_CAPABILITIES.md) and [proposal map](COMTRADE_APPROVED_PROPOSAL_MAP.csv). Run 46017881854, job 140569590630: five HTTP 200; annual/monthly merchandise, availability and release updates nonempty; annual services empty, content unverified. Existing COMTRADE_API_KEY reused; authenticated-header access verified, key enforcement not independently tested. Free access only, provider 500 calls/day and 100,000 records/request; proposed local 400/day and 10,000/request, runtime metering pending. No paid fallback, premium/trial/bulk/async, external raw redistribution or commercial activation pending rights review. Historical AIS archive only. No substantial application code or deployment.

## Batch 1 owner-approved scope and verification
Owner approved all 63 Batch 1 capabilities on 2026-11-27 ET: ten new permanent IDs and 53 extensions; proposed registry 471 features, 214 sources/access records, 55 distinct credential/contact references. [Approved specifications](FREE_API_BATCH_1_APPROVED_CAPABILITIES.md) and [proposal map](FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv). Run 46026134435: six bounded verification jobs passed; USDA missing, deferred until last, no network request. WTO Timeseries sample passed after legacy Latin-1 fallback; textual fidelity and ePing/QR/TFAD remain unverified. USITC account only; trade report extraction pending. BLS, Census, NOAA, OpenAlex bounded samples passed, OpenAlex free budget and zero prepaid balance checked. No paid access, trials, cards, overages, production ingestion or substantial application coding. Full endpoint and field rights, quota enforcement, historical coverage and production runtime remain pending.
