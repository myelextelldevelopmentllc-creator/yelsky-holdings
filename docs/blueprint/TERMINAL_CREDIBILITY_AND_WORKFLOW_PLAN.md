# Terminal credibility, workflow and analytics extension — 29 November 2026

Companion to [foundation-first plan](FOUNDATION_FIRST_90_DAY_PLAN.md).
Owner-requested scope is recorded here as extensions to existing IDs or
deferred proposals, not new permanent IDs. Existing 30-ID priority window,
zero-paid-access, source rights, P0 freeze and release gates remain.
The following ID mapping was checked against FEATURE_REGISTRY.csv on main
770ae27556487bc2cf8310bb649eb3322e7913d4. Registry entries establish scope,
not verified runtime. No claim of Bloomberg product equivalence.

## Stage 0 — engineering practices and release integrity

- CORE-010/012, UI-021: numbered, checksumed, engine-specific reversible
  migrations; SQLite and D1 share logical contracts, not necessarily SQL
  dialect or identical physical tables. Test upgrade from retained versions,
  fresh creation, rollback or tested restore, compatibility and no lost
  rows; never assume the proposed 71 tables are all deployed.
- UI-021, QUANT-021, CORE-013: offline fixtures, including edge cases and
  property-based or deterministic seeded generative tests. Check ranks
  0–100, monotonicity with explicit tie rules, valid missing-data handling,
  raw price = split-adjusted price × explicitly defined split divisor
  (only for the specified convention), cash-flow and unit invariants.
  Keep split-only and total-return adjustments distinct.
- CORE-009/010/011/018, UI-027: sanitized browser errors and ingestion
  failures in an owner-only status surface, grouped by release/source and
  error class; do not log secrets, private library contents or raw personal
  data. Fail tests on unexpected app errors and duplicate declarations.
- UI-021: benchmark offline representative data at fixed documented hardware
  and browser/CI configuration. Proposed initial budgets: US-universe screen
  p95 <=2 s, initial usable page p95 <=3 s, ordinary interaction p95 <=1 s.
  First measure baseline and establish stable sample sizes; enforce calibrated
  budgets and regression thresholds only after repeatable measurements.
  Test full universe and populated mobile UI, not small fixture alone.
- CORE-012, UI-021: versioned release tags and per-merge changelog entries
  after full CI passes; document source/schema/algorithm versions, rollback
  artifact and changes. Owner-approved release, no automatic production push.
- Offline provider fixtures: source-specific allowed fields, version, date,
  expected units, schema and rights metadata; synthetic if actual samples
  cannot be retained or redistributed. Never require live API calls in
  baseline test suite.

## Stage 1 — trustworthy numbers and canonical data (before dashboards)

| Capability | Existing scope anchors | Acceptance |
| --- | --- | --- |
| Explain-this-number inspector | UI-022; CORE-008/009/012; QUANT-023 | Click a supported fact or calculated value; show raw source/filing, economic period, public availability and actual first-known date, units, formula version, dependencies, exclusions and link to evidence. Missing lineage explicit; never fabricate source time. Start with SEC facts, ROIC and market cap; extend every metric by contract. |
| Reference company dataset | CORE-003/004/007/008/013; UI-021 | About 20 independently hand-reviewed companies, positive and negative cases covering splits, dividends, mergers, restatements, share classes, ticker reuse and delistings; accession and exact period/unit, expected value/tolerance, review date and permitted provenance. Frozen version; every release must reproduce applicable gold values. Do not use current outputs as gold labels. |
| Ingestion quality and quarantine | CORE-010/011/012; BRAIN-021 | Typed checks for units/scale/sign, duplicate facts, accounting identity using comparable periods/scope/currency, outliers and missing values. Tolerance and known exceptions versioned. Distinguish hard schema errors from reviewable outliers; raw immutable record retained if rights allow, invalid derived fact excluded, reasons and reviewed correction logged. |
| Unified source status | UI-027; CORE-010/011/018 | Per source latest successful/attempted ingest, rows loaded/quarantined, failure counts, age, expected cadence, actual budget used and limit/scope; unknown quotas shown as unknown. Failures cannot advance success timestamp. Redact secrets and private raw data; no fake uptime. |
| Field catalog (FLDS-inspired) | CORE-014/015; UI-022; CORE-009/010 | Search stable field IDs, aliases, definitions, types, units/scale, currency basis, source rights, coverage and available historical range. Use versioned data dictionary as one source of truth for screen, inspector and query engine. |
| Provenance export | UI-014; CORE-008/009/012 | CSV/XLSX includes stable entity/field IDs, as-of, observation period, source and unit/currency; formula and version/lineage sheet where appropriate. Redact private/restricted fields; protect against spreadsheet formula injection. |
| Learning from corrections | CORE-005/010/012; EXPOSURE-005; BRAIN-021/024 | Append immutable reviewed error/correction with original and replacement, reason, timestamp, evidence and actor type. Curate labelled benchmark additions separately from held-out evaluation; no automatic training or evidence promotion. |

Build the field catalog and metric lineage contract alongside P0 schemas;
query engine and live formulas depend on those contracts, not ad hoc endpoints.

## Stage 2 — common analytical engine, graph and quant

| Capability | Scope anchors | Acceptance / dependency |
| --- | --- | --- |
| Typed query language (BQL-inspired) | CORE-015; QUANT-001/020; BRAIN-023/024 | Deferred new-scope proposal if existing extensions prove insufficient. Typed allowlisted field/filter/group/window AST, explicit universe, as-of and unit checks, bounded cost and pagination; parameterized execution, no arbitrary SQL/code, source rights enforcement. Same deterministic evaluator for UI, exports and read-only AI. |
| Relative-value peer table | DEALS-002/006; QUANT-022; TERMINAL-022/023 | User chooses peers/metrics; matching periods, definitions, currencies and coverage; configurable peer ranks and median; no inferred comparable if incompatible. |
| Custom baskets and indices | RISK-001/013/016; EQUITY-001; QUANT-020 | Proposed extension; version constituent membership, weights and rebalance dates, corporate actions, delistings, cash and fees; report price vs total return and point-in-time benchmark. |
| Correlation/regression/spreads | TERMINAL-044; RISK-012/018 | Common series frequency and date intersection, returns vs levels specified, minimum observations, rolling windows and missing-data behavior; show sample size, method and uncertainty, no causal claim. |
| Portfolio scenarios | RISK-005/018; EXPOSURE-016/021 | Apply explicit factor/FX/commodity/country shocks with signed exposure and units; differentiate directly measured, assumed and unquantified propagation; report sensitivity and assumptions. |
| Relationship-change alerts | TERMINAL-050; UI-019; EXPOSURE-005/006/017; INTEL-015 | Confirmed edge and revenue-share threshold changes across comparable periods; separate new disclosure, explicit termination, changed magnitude and absence in reviewed material. Deduplicate alerts; no inference that omission proves termination. |
| Graph snapshot and diff | EXPOSURE-017/022; CORE-008/012 | Persist versioned reviewed snapshots and compare two as-of cutoffs; added/removed/changed/unknown with evidence and review times; immutable snapshots and reproducible diff. |
| Event-to-exposure propagation | EXPOSURE-009/011/012/016/021; INTEL-008; MACRO-038 | Typed dated event → permitted country/commodity/entity identifiers → reviewed edges; bounded paths, cycle handling, source citation per hop, distinguish plausible exposure from measured impact; no fabricated weights or causal inference. |

Stage gate: P0 schema/temporal fixtures, reviewed benchmark and verified
relationship evidence. Build graph diff before alerts, graph/identifier coverage
before propagation. Stage 2 does not promise full graph coverage.

## Stage 3 — integrated markets and economic research

- Unified event calendar: MACRO-035, INTEL-004/005/006, EQUITY-031, CORE-013,
  CORE-022. Merge typed event records across earnings, filings, macro releases,
  conferences and index changes where licensed; distinguish expected vs confirmed,
  timezone, actual release, revisions, entity/watchlist filters, source and
  deduplication. Connect event detail to exposure only after Stage 2 gate.
- Estimates/surprise workspace: TERMINAL-051/052/059, EQUITY-013. Point-in-time
  estimate snapshots, consensus source/coverage, report date, actual versus
  estimate on same basis, surprise and revisions; no fabricated consensus or
  paid feeds. Distinct public guidance and analyst estimates.
- Movers/heatmaps: TERMINAL-034/035/036/045/046, INTEL-001. Dated end-of-day
  gains/losses, relative volume, market-cap weights where available, missing
  coverage, linked news without inferred causality; live/intraday only with
  verified data rights and budget.
- News relevance and sentiment: INTEL-001/007/008, TERMINAL-050. Versioned
  relevance criteria, evaluated sentiment with uncertainty and source timestamps;
  deduplicated opt-in topic alerts, no raw article redistribution.
- Rates/fixed-income: MACRO-009/013, DEALS-018–021/025/027/035. Dated yield
  curves, bond cash flows, yield, duration, convexity with conventions
  (day count, settlement, compounding and clean/dirty prices). Credit-spread
  monitor distinct from CDS quotes; CDS and swap curves are deferred proposals
  pending lawful free quotes, tenor/contract conventions and fixtures.
  Never substitute bond spread for CDS. Options RISK-023/TERMINAL-061 and
  TCA RISK-025 retain separate methodology/coverage gates.

## Stage 4 — connected research workflow and private Brain

- Notebook/live-linked charts and tables (UI-013/005/006/009/022, BRAIN-019):
  persist stable query/view reference and original immutable cited snapshot,
  optionally refresh preview, show changed-since-note marker, do not silently
  change original thesis evidence. Private storage and export controls.
- Search prior research (CORE-014, BRAIN-002/003/024, UI-013/006): index
  owner notes, saved screens, notebook links and permitted AI answers; source,
  scope, date filters; local/owner-isolated search with delete/reindex support.
  Treat prior answers as notes, not authoritative evidence.
- Command palette (UI-002/003/017/023/024): consistent <security> <function>
  grammar, field/search examples, permission/coverage/freshness label, history
  and favorites, conflict-free shortcuts and per-function help. Add tests for
  keyboard/focus, unknown commands and unavailable data.
- Launchpad-style linked/custom monitors (UI-004/005/006/008/026, TERMINAL-049/050):
  common entity context and opt-in linked panels, custom typed field columns,
  watchlist filters, conditional formatting, sortable units and explicit
  freshness. Preserve local preferences and accessibility; no fake live feed.
- Shared historical date/views (UI-025/006/022, CORE-008): saved view carries
  public/known as-of semantics and query version; linked panels honor same cutoff
  or visibly mark unsupported history. URL/export links contain no private
  payload or secret; sensitive local views resolve only for authorized owner.
- Live Excel formulas (UI-014, CORE-015): deferred proposal, not implied by
  existing export ID. After typed read-only query API and rights review, consider
  Excel add-in/custom function =YELSKY(...) with documented deployment and
  platform entitlements, dated refresh and error/missing states, owner auth,
  cache/budget, provenance and no macro execution. No paid dependency or hosted
  service approved; retain standalone XLSX/CSV as default.
- Auditing (CORE-012, BRAIN-024, UI-018): reviewed append-only change events
  for mappings, edges, settings and tools, actor, before/after, timestamp,
  reason and version; local privacy and retention policy. Messaging/collaboration
  deferred for solo-user workflow; no collaboration runtime until owner needs it.

## Existing registry scope verification

DES security/company overview → TERMINAL-001; FA → TERMINAL-014–016;
HP historical prices → TERMINAL-032; GP charts → TERMINAL-033 (candlesticks)
and UI-009 (interactive charts). EQS → QUANT-001/019–024; PORT → RISK-001;
SPLC → EXPOSURE-001–025; HDS → EQUITY-002–006; MGMT → TERMINAL-003,
EQUITY-015/016. ECO/WECO → MACRO-035; earnings → INTEL-005, TERMINAL-051;
CACS → CORE-013. OVME → RISK-023 (Greeks/scenario sensitivity, not proof of
complete options pricing terminal); TCA → RISK-025 (historical cost/slippage
scenarios, not live execution monitoring). All are verified ID/name mappings,
not verified implementation, completeness or identical commercial functions.

## Usability and implementation standard

Dense aligned numeric tables, units in headers, consistent precision,
parentheses and color for negative values without relying solely on color,
keyboard navigation and mobile parity. Export and shareable authorized view
references where supported, with missing-state explanation. Target fast
interactions, measure before enforcing. Do not export every panel indiscriminately:
restricted data and private notes are not shareable by default.

## Prioritization and freeze

Within current 30-ID window prioritize metric provenance and field dictionary
(CORE-009/010/012), data-quality fixtures and source health (UI-021/027),
then typed query contract and exposure evidence. Relative value and unified
calendar follow validated data contracts. Live Excel formulas, broad market
functions, rates/derivatives, and collaboration do not displace P0. Where a
requirement has only a related anchor (query language, live add-in, baskets,
CDS/swaps), record proposal in this file until post-freeze owner approval and
duplicate-ID reconciliation. No new ID, registry status change, license grant,
production service, or runtime coverage claim results from this planning update.
