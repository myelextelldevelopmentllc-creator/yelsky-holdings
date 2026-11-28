# Development checkpoint — 28 November 2026 ET

Audited main `4d1714136057b7e013fd9763e43db571a2e3d0a0` against
`IMPLEMENTATION_PLAN_V03.md` and `MIGRATION_PLAN.md`.

## Current stage

YELSKY is an existing US equity research workbench being expanded into the global
blueprint. PR D now has the registry validator, bounded transport, private status
integration, a reviewed keyless indicator pilot, and the shared provider endpoint
registry. This increment adds a GLEIF legal-entity identity candidate adapter,
analyst review flow, and a separate private disclosed-relationship graph with
effective dates, evidence provenance, browser review/export, and SQLite import.
No relationship is linked automatically. One bounded live API response passed schema validation
on 28 November; the endpoint is enabled under its reviewed ten-request/day cap.
PR A preservation fixtures, PR B optional terminal shell and PR C additive
identity pilot exist on main. Their existence does not complete the wider phases.

| Blueprint phase | Evidence and remaining scope |
| --- | --- |
| 0: audit and source governance | Blueprint and approvals recorded; 528 feature/coverage rows and 224 source/access rows reconcile. Endpoint rights and release verification remain incomplete. |
| 1: identity, ingestion and provenance | SEC ingestion, additive issuer/listing identity pilot, GLEIF candidate search and analyst-reviewed issuer identity flow implemented; snapshot-based point-in-time listing history reader and offline OpenFIGI candidate/review pilot with browser workspace added; global instrument resolution, historical listing validity and cross-listings remain incomplete. |
| 2: analytics, screening and graph foundation | Screens, valuation, legacy issuer graph and a separate reviewed legal-party graph implemented. Filing-backed Lucid/Panasonic and Solésence/BASF candidates are available; neither is confirmed or imported until analyst review. Broad counterparty coverage and graph analytics remain incomplete. |
| 3: global macro and international sources | FRED integration and a bounded NY Fed GSCPI vintage pilot exist; other audited credentials are not production connectors. |
| 4: exposure/equity graphs and terminal | Optional Terminal 2.0 shell exists; linked exposure/equity graph engines remain pending. |
| 5: Brain orchestration | Existing retrieval, deterministic research and optional hosted AI routes; Qwen/Llama, FAISS and MLflow remain candidates, not installed runtime capabilities. |
| 6: Atlas | Approved source/capability planning; no validated integrated Atlas runtime established by this audit. |
| 7: portfolio, backtests and Lab | Manual paper tools and selected calculations exist; point-in-time universe, delistings and adjusted-return gates remain. |

PR #63 is merged. Later Batch 6/7 reconciliation is already on audited main:
33 approved proposals, eight new IDs and 25 extensions. Do not redo those batches.
PR #65's acquisition probe exit-status fix is merged. Tiingo and FEC have
follow-up passing sample checks recorded in `FINAL_ACQUISITION_APPROVED.md`;
CoinGecko and USDA diagnostics remain unresolved.

## Current PR D state

- `python3 -m research.registry_validation` checks CSV structure, nonempty tables,
  permanent ID uniqueness/format, matching feature names and identity sets,
  source/access equality, and candidate-source references. Invalid input exits 1.
- `research.provider_control` provides a default-disabled exact-GET or reviewed JSON POST endpoint,
  purpose, dated rights evidence and verified-free-access gate plus durable daily
  request reservations. SQLite serializes concurrent reservations. Failed requests
  retain their reservation; caller transactions cannot be accidentally committed.
- `PROVIDER_ENDPOINT_REGISTRY.csv` ties each runtime policy to a source and access
  record, review status and expiry, free-access evidence, daily budget, method,
  byte, timeout, and cache-freshness caps, cache visibility, revision handling, and public status
  fields. The registry validator rejects unsafe endpoints and enabled policies
  without reviewed free-access evidence. GSCPI loads its endpoint and limits from
  this record instead of hardcoding runtime permissions.
- GLEIF search uses that same policy model with a legal-name query allowlist, a
  ten-result page cap, and a ten-request/day YELSKY cap. One bounded live response
  returned HTTP 200, JSON:API content type, a `data`/`meta` envelope, and a record
  normalized into the expected legal name, LEI, jurisdiction and status fields.
  The response was 3,597 bytes; raw response content was not retained. Runtime is
  enabled. The Entity Identity Review workspace compares private candidates with
  a selected YELSKY issuer and available SEC filing. Confirmation is exported
  from the static browser and imported into the private SQLite issuer master only
  through `gleif-import-review`, which requires a prior search, known CIK, reviewer
  and evidence note.
- NY Fed GSCPI is the first enabled keyless pilot. Its exact CSV endpoint uses
  one durable request reservation per UTC day, disables redirects, caps transfer
  size and timeout, and retains each release vintage in a private SQLite cache.
  Data & Coverage exposes only the latest reading, vintage, cache count and
  attribution. A failed request leaves the previous cache intact and does not
  block the SEC refresh. Other legacy connectors remain outside these controls.
- Existing feature IDs YEL-CORE-009, YEL-CORE-010, YEL-CORE-017 and YEL-CORE-018
  cover this work. None of these full requirements is declared complete. No IDs,
  credential references, subscriptions or framework migrations are added.

## This increment

Added `research.listing_history` to read the latest retained exchange-directory
snapshot at or before a timezone-aware cutoff, or return filtered snapshot history.
The output identifies source hashes and timestamps and states its interpretation.
No provider calls, database migrations, global instrument joins, or delisting
inferences were introduced. The supplied 35-chapter coverage audit and an
unconfirmed Solésence/BASF filing candidate are included as blueprint records.

## OpenFIGI mapping pilot

- `research.openfigi_pilot` normalizes paired request/response files offline, limits
  requests to ten venue-scoped ticker or ISIN jobs, and retains only FIGI,
  composite FIGI and share-class FIGI values plus private request provenance.
- The browser review workspace compares exact ticker strings with a separately imported
  listing snapshot but does not equate venue labels. Every decision requires an HTTPS
  evidence link, reviewer, note and attestation; the import CLI enforces the attestation.
  Drafts stay in memory until export. Only confirmed identifier-to-FIGI associations
  resolve; no issuer, security, ADR or FIGI hierarchy links are created.
- The live API path remains absent. Existing authenticated sample evidence does not
  establish production rights, coverage, account-wide quota enforcement or historical
  effective dates. No paid calls or automated provider access were added.

### OpenFIGI provider-control gate

The offline candidate normalization and browser review work are complete through PR #83. This increment adds reviewed POST support with allowlisted mapping fields, canonical body hashing, and explicit 413/429 stop behavior. The openfigi-v3-mapping-pilot registry policy remains pending, disabled, and not verified for free access; the loader fails closed. No API key was read and no provider request was made. The SQLite quota counter is local to one database, so account-wide quota enforcement, secret storage/redaction, enum validation, and field-level rights remain prerequisites to activation.

### Shared D1 budget groundwork

Added a server-side D1 reservation helper and migration 0003. The single SQL upsert keeps a daily YELSKY request ceiling shared across Worker instances that use the same D1 database, and records only the last method and POST body digest. The helper fails closed unless the caller supplies an approved, enabled, free-access-verified policy with verified YELSKY quota scope. No provider route consumes this helper yet. The committed public Wrangler configuration has no D1 binding, and the private example contains a placeholder database ID, so shared enforcement is not active or deployed. It cannot meter manual use of the provider account outside YELSKY.

## Validation

The OpenFIGI pilot's six focused offline tests pass locally; CI now includes a Playwright review-workspace smoke test. Local browser run could not start because Chromium is unavailable in this workspace. No OpenFIGI API calls were made.

The prior local suite passed 149 Python tests. This OpenFIGI pilot's five focused tests passed locally. This increment adds tests for
candidate IDs and audited review-ledger import. Registry check: 528 features,
528 coverage rows, 224 sources, 224 access rows, three endpoint policies (two approved, one pending), zero errors. Focused provider
tests cover vintage preservation, malformed data, private cache round-trip,
daily request exhaustion, transport failure accounting and refresh isolation.
Synthetic regressions cover endpoint/purpose/method denial, expired reviews,
missing rights, UTC dates, quota exhaustion, persistent failure accounting,
concurrent connections, caller transaction preservation and corrupt registries.

Local browser suite could not launch because `/usr/bin/chromium` points to a
missing executable. No browser parity or deployed-device result is claimed.
The existing full Python/JS/browser CI remains the review gate and also runs
registry validation when blueprint CSVs change. One representative public GLEIF
request was made for the schema check; no credentials, paid access, or deployment.

## Next implementation increments

1. Run the end-to-end analyst relationship review in a browser and import the
   confirmed Lucid/Panasonic ledger into a disposable private database. Verify
   that candidate edges stay out until human confirmation and that rejection,
   re-import, and effective-date cutoffs behave as designed.
2. Extend this graph to document-backed customer relationships only when the
   named counterparty and direction are explicit in filing evidence. Keep legal
   parties separate until a reviewed identity mapping is available.
3. Configure the private D1 binding through the reviewed Cloudflare setup before
   connecting the shared budget helper to a provider route. Then review the YELSKY
   quota scope, secret handling/redaction, current OpenFIGI enums and field-level
   input/retention rights. Keep the mapping policy disabled until those gates pass;
   the offline pilot does not establish historical FIGI assignments or legal listing validity.

Budget limitations: limits apply per stable policy ID per UTC day in one local
SQLite database. They do not meter other machines, manual account use, monthly
credits or byte quotas. Do not activate an endpoint until its full account and
transport limits are enforced. No public redistribution follows from a passing
sample or from a policy reservation.
