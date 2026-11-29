# Implementation plan — v0.3

**Current execution order:** [Foundation-first 90-day reconciliation](FOUNDATION_FIRST_90_DAY_PLAN.md) supersedes prior next-step sequencing, retaining all approved scope and release gates. PR #96 is merged; integrate outstanding reviewed work before P0 canonical data changes.

Current code checkpoint: [development status](DEVELOPMENT_STATUS.md).
The [reconciled 48-hour execution overlay](SPRINT_48H.md) compresses scheduling
while preserving every approved requirement and the review/release gates below.
PR #75 is merged; current main includes enabled bounded GLEIF search after the
recorded schema check and an analyst-reviewed disclosed relationship graph.
Next: review/export/import integrity, document-backed customer evidence, then
point-in-time global listing history. Do not redo completed acquisition batches.

## PR A: feature-preservation audit and baseline (P0; first code change)
Branch feature/terminal-v2-foundation from latest approved main. Read dashboard.html, interface.js, terminal.js, workbench.js, valuation.js, all other client modules and existing tests; inventory every route/tab/control/storage key/API/export. Record expected behavior, fixture, test ID and new location; do not move or delete features yet. Run python3 -m unittest discover -s tests -v, existing JS and browser CI as documented in workflow; verify anonymous and owner-isolated behavior with safe fixtures. Capture screenshots and build snapshot, record failures rather than silently relax tests. Add tests for route aliases, back/forward, saved scan/watchlist, private sync isolation, model edits, filings, chart data, notes, paper ledger, price rules, export/download and missing data. Gate: every legacy route and control has a mapped destination and regression coverage; existing tests pass or explicit blocker recorded. No live credentials needed for synthetic baseline.

## Existing navigation map (static evidence; verify in PR A)
| Legacy route | New workspace |
|---|---|
| desk | Home |
| universe | Quant / Scan builder |
| watchlist | Portfolio / Markets |
| terminal | Equities / Research terminal |
| brain | Brain |
| investments | Portfolio / Decisions |
| news | Intelligence / News |
| models | Deals / Modeling |
| calendar | Intelligence / Calendar |
| methodology | Quant / Methodology |
| guide | Help |
| data | System / Coverage |
| storage | System / Private storage |
Terminal tabs: snapshot, filing, brain, investments, check, charts, compare, ideas, portfolio, alerts, settings. Preserve direct routes and all tab functions; add new links without deleting old ones. Keep legacy accessible until parity proven. 

## PR B: alternative Terminal 2.0 shell
Use original dark navy/gold design, light/system retained, responsive keyboard and accessible controls. Reuse DOM/component APIs and calculations, shared context with opt-in links. Feature flag, no forced default change; route compatibility and storage round-trip. Add autocomplete, pins, history, linked groups, templates, inspector, AI entry and function directory. Regression tests compare old and new data, exports and settings. No fake data on production panels.

## PR C: universal entity registry
Inspect real SQLite schema. Add reversible entity and identifier tables alongside existing CIK/listings, deterministic mapping, effective date and provenance. Seed existing US issuer/security rows without destructive re-key. Test idempotency, collision handling (same ticker different exchange, ADR/cross-listing), as-of, rollback, and baseline screen/valuation equality. Then GLEIF/OpenFIGI/foreign listing pilots.

## PR D: provider control and first data pilots
Implement registry manifest validator, endpoint allowlist, redacted diagnostics, cache, rate budget, no paid overage, source freshness, rights gate and UI status. Probe existing credentials only when owner supplies them in secret manager and endpoint cost verified. Keyless NY Fed, OFR, World Bank, GLEIF pilots plus permitted SEC 13F/Form 4. Then BEA/EIA and approved keys. Store source time, retrieved time, revision, coverage and units. Do not publish before permission review; failures leave existing refresh working.

## PR E onward: graph and analytical expansion
1. Evidence-backed typed edges and US supplier/customer pilot, index/ownership/board graphs; company links distinguish estimates and disclosed relationships.
2. Global financial and macro sources in jurisdiction batches; preserve separate discovery and eligibility, FX/accounting/vintages.
3. Brain typed read-only tool orchestration, local model preferred, private corpus isolation, citations and reproducible calculations.
4. Atlas aggregate port/trade first, permitted commercial AIS/ADS-B and hazard/satellite later, cargo uncertainty and privacy.
5. Liquidity, industry IO, industrial and research networks, deals/risk/backtests; digital assets after source rights.
6. Complete data/feature matrix and tests by module before announcing coverage or release. No production deployment without validated snapshot and review.

## Review and change management
Every new idea mapped to stable ID or explicit extension, dependencies, access/license, acceptance test, status and changelog. Feature statuses only changed with implementation evidence; a merged doc PR does not count as implemented. Each code PR reviewable and reversible, no auto merge or production deployment. P0 gate precedes redesigned default interface.

## Global monitoring execution overlay (proposed)
See [GLOBAL_MONITORING_PLAN.md](GLOBAL_MONITORING_PLAN.md). During coding-limit downtime acquire eligible P1 credentials and document endpoint rights, sample response formats and quota budgets; do not activate all providers. Prioritize production health and shared provider framework, then keyless weather/economic index pilots, EIA/Ember and selected regional electricity sources, then linked hazard/exposure/Brain. Existing PR A/B/C/D/E sequencing and release gates remain applicable; no app rewrites or deployment. Dates are stretch planning targets, not commitments.

## NASA and provider capability audit overlay
Apply [mandatory audit policy](PROVIDER_CAPABILITY_AUDIT.md) to every provider. After shared identity and provider infrastructure, prioritize CMR/GIBS/EONET keyless metadata/browse pilots and small Earthdata regional fixtures; expand physical/economic models, space weather and technology research only through validated source and analytical gates. [NASA plan](NASA_CAPABILITY_PLAN.md) defines acceptance. Preserve existing sequencing and parity; no paid use or production deployment in this PR.

## Additional NASA capability overlay
Prioritize credential health and source lifecycle in core controls; then permitted Earth browse, historical disaster/FRP, public space biotechnology and multimedia, and space industry dashboard. See [acceptance and gates](NASA_CAPABILITY_EXTENSIONS.md). No production changes.

## NASA credential verification checkpoint
All three sample/status checks passed in run 45925022494. Next NASA pilot: bounded CMR/GIBS/EONET metadata/browse, separately test protected Earthdata download and FIRMS availability/data endpoints with approved small samples; retain mission retirement/rights gates. Continue acquisition with EIA; audit full documented capability inventory before proposing new IDs. No paid calls or deployment authorized.

## EIA implementation overlay
Apply [EIA approved capabilities](EIA_APPROVED_CAPABILITIES.md): bounded provider checks, canonical bulk manifest and durable historical archive storage, source-linked energy analytics, outlook vintage and accuracy models, then aggregate sector and validated demand nowcasts. PR #35 workflow separate; no paid calls or production changes. Preserve prior roadmap and test gates.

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

## Batch 2 owner-approved scope and verification
Owner approved all 46 Batch 2 capabilities on 2026-11-27 ET: 12 new permanent IDs and 34 extensions; proposed registry 483 features, 214 source/access records, 55 existing credential/contact references. [Approved specifications](FREE_API_BATCH_2_APPROVED_CAPABILITIES.md) and [proposal map](FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv). Run 46036343357: four providers passed bounded metadata/sample checks (13 HTTP 200); USPTO missing, zero requests, deferred at owner direction; six patent roadmap capabilities approved but not activated. USDA remains last. Zero paid access; no paid fallback, cards, trials, overages, paid storage/egress, imagery downloads, climate retrieval or production ingestion. Dataset-specific rights, endpoint entitlements, exact account quotas, runtime quota enforcement and full application tests remain gated.

## Batch 3 owner-approved scope and verification
Owner approved all 63 Batch 3 capabilities on 2026-11-27 ET: seven new permanent IDs and 56 extensions, including extensions of shared new IDs; proposed registry 490 features, 214 source/access records, 55 existing named credential/contact references. [Approved specifications](FREE_API_BATCH_3_APPROVED_CAPABILITIES.md) and [proposal map](FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv). Run 46066377708: EPO and CourtListener bounded probes passed; Grid Status authenticated usage passed but full catalog failed. Corrected run 46066615949: Grid Status free-plan usage, quota headroom and single-dataset metadata passed; full catalog and time-series entitlement remain unverified. ENTSO-E and PJM missing runner secrets, zero requests, deferred; PJM internal-only raw and derived data. No paid access, PACER purchases, premium endpoints, paid fallback, bulk downloads, production ingestion or deployment. Dataset rights, exact account quotas, full endpoint entitlement and runtime enforcement remain gated. Future Grid Status probe manual-only; USPTO deferred; USDA last.

## Batch 4 owner-approved scope
Owner approved all 63 Batch 4 capabilities and 13 alternative-source entries on 2026-11-27 ET. Fourteen new permanent feature IDs and 49 extensions; 504 feature and coverage rows, 217 source/access rows and 55 unchanged named credential references. Three distinct statistical dataset sources added; ten approved alternative entries consolidated under existing providers. [Approved specifications](FREE_API_BATCH_4_APPROVED_CAPABILITIES.md), [permanent ID map](FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv), [source reconciliation](FREE_API_BATCH_4_APPROVED_SOURCE_MAP.csv), [audit](FREE_API_BATCH_4_CAPABILITY_AUDIT.md). AISStream and Global Fishing Watch credentials owner-reported obtained, not read or tested; rights gated. OpenSky deferred, no anonymous workaround. No provider requests, bulk downloads, paid access or production activation. Public aggregate alternatives remain unverified candidates; historical research only with dataset-specific permission, free entitlement, quota enforcement and retention/redistribution controls. No live operational tracking or sensitive targeting. Earlier provider deferrals preserved; USDA last.

Implementation sequence: start with rights review and small public aggregate statistical samples; add schema, unit, coverage and point-in-time tests; only then activate permissioned ingestion with explicit free budgets. Keep AISStream, Global Fishing Watch and OpenSky integration disabled until their respective permissions are established.

## Batch 5 owner-approved scope
Owner approved 67 Batch 5 capabilities and 16 alternative-source entries on 2026-11-27 ET. Sixteen new permanent IDs and 51 extensions; 520 features and matching coverage records, 219 source/access rows and 55 unchanged named credential references. SEC Form N-MFP and N-CEN added as distinct dataset families reusing SEC_CONTACT; fourteen alternative entries consolidated under existing providers. [Approved specifications](FREE_API_BATCH_5_APPROVED_CAPABILITIES.md), [permanent ID map](FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv), [source reconciliation](FREE_API_BATCH_5_APPROVED_SOURCE_MAP.csv), [audit](FREE_API_BATCH_5_CAPABILITY_AUDIT.md). Run 46094182971: one authenticated OpenFIGI mapping and one keyless CFTC aggregate COT row passed; prior FINRA verification retained. Five newly configured keys owner-reported, not read or tested; seven commercial-market vendors rights-gated. No paid access, brokerage operations, bulk downloads or production activation. Exact dataset rights, endpoint entitlement, account quota and runtime enforcement remain gated. Digital assets Batch 6; USDA last.

Implementation sequence: audit existing connector call graphs and stored-data rights, implement fail-closed endpoint allowlists and weighted account budgets, storage and deletion policies, then test authorized public datasets. Use synthetic fixtures for restricted vendors; no paid fallback, broker operations or automatic activation.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
See [final acquisition audit](FINAL_ACQUISITION_BATCHES_6_7.md): 520 unchanged feature rows, 223 source/access rows, 57 distinct data references; 44 present on run 46101096414, 13 absent; source-specific samples and gaps recorded. No production activation, all free-only. New feature ideas remain temporary pending explicit approval.


## Final Batch 6/7 owner-approved reconciliation
All 33 proposals approved. Eight new permanent requirements, 25 extensions; 528 total feature and coverage rows, 223 source/access rows, 57 distinct data references. Four originally proposed standalone items consolidated into existing risk, quality and exposure requirements (B6-009, B6-012, B6-023, B7-008). No original feature rows changed. See [approved scope and evidence](FINAL_ACQUISITION_APPROVED.md) and [mapping](FINAL_ACQUISITION_APPROVED_MAP.csv). No production activation or paid access.

