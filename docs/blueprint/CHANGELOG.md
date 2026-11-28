# Changelog

## Disabled OpenFIGI Worker mapping route — 2026-11-28 ET
- Wired a private Access-protected POST route to the shared D1 budget helper, with strict field/type and response allowlists, byte/time limits, no redirects/retries, and sanitized diagnostics.
- The committed policy has all approval gates disabled; requests fail before reading the body, D1, or API key. Synthetic tests use a stub provider only; no real key, live request, paid access, or deployment.


## Shared D1 provider-budget groundwork — 2026-11-28 ET
- Added an atomic D1 daily reservation helper and migration with verified-policy, expiry, method, request-digest and quota-scope gates.
- Added synthetic SQLite-backed tests to the interface CI workflow.
- No provider route consumes the helper; D1 is not bound in the public config, no API key was read, and no provider request or deployment occurred.


## Reviewed JSON POST provider controls — 2026-11-28 ET
- Extended exact endpoint reservations and bounded transport to reviewed JSON POST requests; request bodies are recorded only by SHA-256 digest.
- Added allowlisted mapping job fields, bounded batches, disabled redirects, and no-retry handling for HTTP 413/429.
- Registered OpenFIGI mapping as pending, disabled, and free-access unverified. No API key read, provider call, or paid access.
- Focused local validation: 21 provider/registry tests pass; registry reports 528 feature rows, 224 source/access rows, and three endpoint policies.


## Enforced OpenFIGI review attestation — 2026-11-28 ET
- Require an explicit attestation in review ledgers as well as reviewer, note and HTTPS evidence URL; retain the evidence link in SQLite and lookup results.
- Add a Playwright smoke test for candidate/listing imports, safe text rendering, gated decisions and ledger export, and run it in interface CI.
- Offline only: no OpenFIGI requests or paid access.


## OpenFIGI browser review workspace — 2026-11-28 ET
- Added a linked static review page for candidate snapshots and optional point-in-time YELSKY listing snapshots. It shows exact ticker-string matches as context only and does not equate OpenFIGI exchange codes to YELSKY exchange names.
- Added explicit confirm/reject decisions with reviewer, note, HTTPS evidence URL and attestation; decisions remain in memory until ledger export.
- Added evidence URL persistence to the private review ledger importer, with an additive SQLite upgrade for prior pilot tables. No provider calls, automatic links or paid access.


## OpenFIGI reviewed mapping pilot — 2026-11-28 ET
- Added offline normalization of paired mapping requests/responses, retaining FIGI, composite FIGI and share-class FIGI values while discarding provider descriptions and raw payloads.
- Added private SQLite candidate/review records and ambiguity-preserving lookup. Only an explicit reviewer decision can add an identifier-to-FIGI mapping; issuer, listing and hierarchy links are not inferred.
- Supports only venue-scoped ticker and ISIN candidates, up to ten jobs per snapshot. No API request, secret read, production activation or paid access was added. Five focused tests pass.


## Point-in-time listing history and blueprint coverage audit — 2026-11-28 ET
- Added a read-only cutoff query over retained exchange-directory snapshots. Results preserve observation timestamps and source hashes and explicitly avoid claims about legal validity, delisting, ticker reuse, or cross-market instrument identity.
- Added the 35-chapter blueprint coverage audit and a filing-backed but unconfirmed Solésence/BASF customer candidate example.
- No external provider call, schema migration, feature ID, entitlement, or production activation was added.


## Global LEI identity candidate adapter — 2026-11-28 ET
- Added GLEIF API terms and endpoint metadata to the shared provider policy registry. Its name-search policy is free/CC0-reviewed, capped at 10 requests/day and 10 results, but stays disabled until the live response schema is validated.
- Added an allowlisted query builder, bounded JSON parser, private candidate cache, and a human-confirmed LEI-to-issuer link with audit note. Search results never create issuer identifiers automatically.
- Connected GLEIF policy status to Data & Coverage and added offline tests. Local suite passes 149 Python tests; registry includes two policies and retains 528 feature IDs.

## Shared provider endpoint registry — 2026-11-28 ET
- Added `PROVIDER_ENDPOINT_REGISTRY.csv` for exact endpoint, source/access binding, rights decision, review expiry, request/response budgets, cache freshness, visibility, revision policy, and public status fields.
- Bound GSCPI runtime access to its approved policy row; the daily request reservation, byte cap and timeout now load from the registry.
- Expanded offline registry validation and fail-closed policy loading tests; local suite passes 143 Python tests, with 528 features and 224 source/access entries unchanged.
- Corrected the checkpoint to reflect merged PR #65 and main after PR #73.

## NY Fed GSCPI keyless pilot — 2026-11-28 ET
- Added one bounded monthly CSV request with a durable daily budget, disabled redirects, byte/time caps, release-vintage retention and attributed private cache.
- Connected the latest indicator status to API Control Center and isolated provider failures from the SEC refresh.
- Added four deterministic pilot tests; full Python suite passes (139 tests). Registry remains at 528 features and now has 224 matched source/access rows.
- Updated [development status](DEVELOPMENT_STATUS.md); no paid access, credentials or deployment.

## PR D provider-control foundation — 2026-11-27 ET
- Added offline registry validation and default-disabled endpoint/purpose/free-access policy gates with persistent daily request reservations.
- Added corruption, denial, transaction and concurrent-budget regression tests; existing connectors are not activated or migrated.
- Recorded phase-by-phase implementation evidence and remaining gates in [development status](DEVELOPMENT_STATUS.md).
- Preserved all 528 feature rows and 223 source/access rows; no new IDs, credentials or paid access.

## BEA owner-approved specification (proposed)
- 22 approvals mapped to eight new IDs and 14 extensions; 432 features, 205 sources, 54 references. Old feature/source rows retained; coverage enriched.
- 13-family catalog and NIPA sample passed; later metadata run HTTP 503; no other entitlement claims. Corrected integrated accounts publication source to Federal Reserve Z.1.
- No production changes; individual endpoint, file, rights and acceptance gates remain.

## EIA approved scope (proposed)
- All 12 proposals mapped: three new permanent IDs, nine existing-ID extensions (424 total); six dataset/access entries (184 total); 54 existing credential/contact references.
- Initial root catalog sample passed; WTI and old manifest tests failed, follow-up workflow in PR #35 confirmed root catalog and canonical manifest (29 archive records), but WTI timed out. Bulk ingestion, source rights and acceptance requirements documented; no production code or feature implementation changes.

## NASA verified access (proposed)
- Recorded three passing sample/status tests on main, dated quota evidence and owner-reported token expiry; no credential values. Five access records updated without altering source or feature IDs.
- Protected Earthdata downloads, FIRMS data endpoints, other NASA capabilities and publication rights still require separate verification. No runtime or deployment changes.

## Additional NASA capability approvals (proposed)
- Eight approvals: three new IDs and five existing-ID extensions (421 total); four source entries (178 total), no additional credential names (54 total).
- Added acceptance criteria, source rights and inventory updates; EPIC approved for Earth viewer scope. Documentation only; no activation, secrets, purchases or production changes.

## NASA expansion and provider audit policy (proposed)
- Mapped all 23 approved proposals; 13 new IDs, 10 extension mappings; 418 unique feature IDs. Preserved all 405 prior rows and statuses.
- Added 20 NASA sources/dataset/service entries (174 total); reused existing credentials (54 distinct references). Added acceptance criteria, source gates and permanent capability audit policy.
- No implementation, secret values, live requests, subscriptions or deployment. Documentation and catalog coverage are not proof of entitlement.

## Global monitoring expansion (proposed)
- Added 7 permanent IDs, 9 scope extensions and 27 source/dataset entries. Preserved all prior feature, source and credential rows byte-for-byte.
- Expanded acquisition priorities, source rights, weather/energy/index plan and feature-source coverage. No actual secret values, subscriptions, endpoint calls or runtime changes.

## Terminal 2.0 shell — PR B
- Added an optional navigation shell over the published dashboard, with a function directory, company commands, pins, recent locations, saved workspace templates and a Brain shortcut.
- Added two opt-in security link groups for the research terminal and data inspector. The inspector reads observations and source details from the published snapshot.
- Added browser checks for legacy routes and tabs in both modes, exact CSV parity, model edits, history, missing evidence, themes and mobile layout. The PR A baseline passed on merged main at `e3fe1d9`.

## Terminal 2.0 foundation — PR A (proposed)
- Added legacy static contract and browser navigation/history/persistence regression checks. Existing application files, feature IDs and storage formats unchanged.
- Added USGS Landsat/M2M and PatentsView/USPTO ODP candidate source and credential mappings (127 entries, 49 distinct references; includes contact and username identifiers).
- Added full Python baseline to interface CI; execution pending CI. No deployment or live provider access.

## v0.3 — 2026-11-26 (proposed)
- Recorded owner approval of prior proposals; retained 393 previous feature rows unchanged; appended five UI IDs (398 total).
- Added eight source/access entries (125 total); credential/access mapping for all 125 and candidate source pools for all 398 feature IDs.
- Added phased implementation plan and feature-preservation acceptance gates; no implementation status changes, secrets, paid calls or production changes.

## v0.2 — 2026-11-26 (proposed)
- Mapped 53 requested proposals; 34 new permanent IDs and 19 expanded existing requirements.
- Retained all 359 original registry rows and statuses; 393 IDs total.
- Added 30 candidate source/dataset entries with access and licensing gates; no entitlement tests.
- Added digital assets module and per-proposal acceptance criteria; no application code, migrations or runtime changes.

## v0.1 — 2026-11-26
- Reconstructed Markdown/CSV baseline from original documentation package; retained all feature IDs and candidate scope.
- Added existing Nasdaq Trader and FMP sources.
- Static reconciliation, migration plan and proposed ADR; no application code changed.
- Original screenshots and binary PDF/XLSX excluded from Git; retained in original package.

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

## Batch 5 owner-approved scope
Owner approved 67 Batch 5 capabilities and 16 alternative-source entries on 2026-11-27 ET. Sixteen new permanent IDs and 51 extensions; 520 features and matching coverage records, 219 source/access rows and 55 unchanged named credential references. SEC Form N-MFP and N-CEN added as distinct dataset families reusing SEC_CONTACT; fourteen alternative entries consolidated under existing providers. [Approved specifications](FREE_API_BATCH_5_APPROVED_CAPABILITIES.md), [permanent ID map](FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv), [source reconciliation](FREE_API_BATCH_5_APPROVED_SOURCE_MAP.csv), [audit](FREE_API_BATCH_5_CAPABILITY_AUDIT.md). Run 46094182971: one authenticated OpenFIGI mapping and one keyless CFTC aggregate COT row passed; prior FINRA verification retained. Five newly configured keys owner-reported, not read or tested; seven commercial-market vendors rights-gated. No paid access, brokerage operations, bulk downloads or production activation. Exact dataset rights, endpoint entitlement, account quota and runtime enforcement remain gated. Digital assets Batch 6; USDA last.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
See [final acquisition audit](FINAL_ACQUISITION_BATCHES_6_7.md): 520 unchanged feature rows, 223 source/access rows, 57 distinct data references; 44 present on run 46101096414, 13 absent; source-specific samples and gaps recorded. No production activation, all free-only. New feature ideas remain temporary pending explicit approval.


## Final Batch 6/7 owner-approved reconciliation
All 33 proposals approved. Eight new permanent requirements, 25 extensions; 528 total feature and coverage rows, 223 source/access rows, 57 distinct data references. Four originally proposed standalone items consolidated into existing risk, quality and exposure requirements (B6-009, B6-012, B6-023, B7-008). No original feature rows changed. See [approved scope and evidence](FINAL_ACQUISITION_APPROVED.md) and [mapping](FINAL_ACQUISITION_APPROVED_MAP.csv). No production activation or paid access.


## Universal identity pilot — YEL-CORE-001
- Add reversible SQLite issuer/listing bridges, deterministic IDs, source-backed identifier observations and observation-cutoff lookup through explicit CLI commands.
- Verify idempotency, exchange ticker collisions, caller rollback, migration failure atomicity and legacy row preservation. Global instrument and cross-provider matching remain pending.

- Validated GLEIF's live legal-name search response with one bounded JSON:API query and enabled the reviewed, ten-request/day runtime policy. Added the Entity Identity Review page, private candidate snapshot import, issuer/SEC filing comparison, browser-stored reviewer decisions, and a fail-closed CLI ledger importer that applies only explicit confirmations.
