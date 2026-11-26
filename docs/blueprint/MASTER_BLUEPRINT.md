# YELSKY | Master Development Blueprint v0.2
26 November 2026 • Proposed v0.2 expansion • v0.1 baseline retained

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
