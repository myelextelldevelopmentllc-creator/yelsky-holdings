# Yelsky blueprint

Start with [Master Blueprint](MASTER_BLUEPRINT.md), [feature registry](FEATURE_REGISTRY.csv), [source registry](DATA_SOURCE_REGISTRY.csv), [logical schema](DATABASE_SCHEMA.md), [repository audit](REPOSITORY_AUDIT.md), [migration plan](MIGRATION_PLAN.md), [ADRs](decisions/ADR-001.md), [OCI Brain deployment stages](OCI_BRAIN_DEPLOYMENT.md) and [changelog](CHANGELOG.md). Module-specific registries are in modules/. This is a review baseline, not a deployment or verified implementation claim. Existing docs outside this folder are unchanged.

## v0.2
[Expansion requirements](V02_EXPANSION.md) · [Proposal mapping CSV](V02_PROPOSAL_MAP.csv) · [Source access and licensing](V02_SOURCE_GATES.md). All earlier feature IDs and docs retained. Draft until reviewed and merged.

## v0.3
[Approved scope](V03_APPROVED_SCOPE.md) · [API credential registry](API_CREDENTIAL_REGISTRY.md) · [Feature-to-source coverage](FEATURE_SOURCE_COVERAGE.csv) · [Implementation plan](IMPLEMENTATION_PLAN_V03.md). Source registry remains canonical for candidate datasets; CSV contains credential names only. This revision is pending PR review; implementation status unchanged.

## Terminal 2.0 implementation
[Legacy feature preservation audit](LEGACY_PARITY_AUDIT.md) · [Machine-readable contract](legacy_parity_contract.json). PR A adds tests and registry updates only. Legacy default remains unchanged.

[Global monitoring plan and expanded source/credential list](GLOBAL_MONITORING_PLAN.md) — proposed weather, energy and index expansion; no production changes.

[NASA capability plan](NASA_CAPABILITY_PLAN.md) · [NASA proposal mapping](NASA_PROPOSAL_MAP.csv) · [NASA capability inventory](NASA_CAPABILITY_INVENTORY.csv) · [Permanent provider capability audit policy](PROVIDER_CAPABILITY_AUDIT.md). Owner-approved scope; implementation pending.

[Additional NASA plan](NASA_CAPABILITY_EXTENSIONS.md) · [Eight-proposal mapping](NASA_ADDITIONAL_PROPOSAL_MAP.csv). Owner-approved requirements; implementation pending.

[NASA verified access evidence](NASA_VERIFIED_ACCESS.csv) — sample tests completed; broader entitlements pending.

[EIA approved capabilities and bulk ingestion](EIA_APPROVED_CAPABILITIES.md) · [EIA proposal mapping](EIA_APPROVED_PROPOSAL_MAP.csv).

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

## Batch 5 owner-approved scope
Owner approved 67 Batch 5 capabilities and 16 alternative-source entries on 2026-11-27 ET. Sixteen new permanent IDs and 51 extensions; 520 features and matching coverage records, 219 source/access rows and 55 unchanged named credential references. SEC Form N-MFP and N-CEN added as distinct dataset families reusing SEC_CONTACT; fourteen alternative entries consolidated under existing providers. [Approved specifications](FREE_API_BATCH_5_APPROVED_CAPABILITIES.md), [permanent ID map](FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv), [source reconciliation](FREE_API_BATCH_5_APPROVED_SOURCE_MAP.csv), [audit](FREE_API_BATCH_5_CAPABILITY_AUDIT.md). Run 46094182971: one authenticated OpenFIGI mapping and one keyless CFTC aggregate COT row passed; prior FINRA verification retained. Five newly configured keys owner-reported, not read or tested; seven commercial-market vendors rights-gated. No paid access, brokerage operations, bulk downloads or production activation. Exact dataset rights, endpoint entitlement, account quota and runtime enforcement remain gated. Digital assets Batch 6; USDA last.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
See [final acquisition audit](FINAL_ACQUISITION_BATCHES_6_7.md): 520 unchanged feature rows, 223 source/access rows, 57 distinct data references; 44 present on run 46101096414, 13 absent; source-specific samples and gaps recorded. No production activation, all free-only. New feature ideas remain temporary pending explicit approval.


## Final Batch 6/7 owner-approved reconciliation
All 33 proposals approved. Eight new permanent requirements, 25 extensions; 528 total feature and coverage rows, 223 source/access rows, 57 distinct data references. Four originally proposed standalone items consolidated into existing risk, quality and exposure requirements (B6-009, B6-012, B6-023, B7-008). No original feature rows changed. See [approved scope and evidence](FINAL_ACQUISITION_APPROVED.md) and [mapping](FINAL_ACQUISITION_APPROVED_MAP.csv). No production activation or paid access.
