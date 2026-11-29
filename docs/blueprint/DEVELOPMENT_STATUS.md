# Development checkpoint — 28 November 2026 ET

Current GitHub `main`: `52def8cd08b960c66714f54722952a3615027ed5` (read-only KAE readiness doctor).
The detailed technical notes below were first audited against an older main checkpoint. This project-wide matrix and next-step order supersede any conflicting checkpoint or next-step wording in those notes. It does not imply that planned features are complete.

## Current project stage

YELSKY is an existing US equity research workbench expanding toward the 35-chapter global intelligence blueprint. The current focus is foundation work: source governance, issuer and instrument identity, evidence-backed relationship data, and private Brain/Knowledge Access readiness. The wider global platform is not yet integrated.

Recent changes merged on main:
- Private OCI Brain runtime groundwork and a staged deployment plan. No OCI infrastructure or Brain service has been deployed.
- A read-only KAE readiness checklist and Brain API contract. The API contract is not a running service.
- A read-only KAE doctor command. It checks aggregate local readiness; it has not been verified against the owner's private library.

The local workspace also has a clean, unpushed branch `master` at `a48ba1a`. It has no local tracking ref for current GitHub main. Reconcile it before carrying those changes forward; do not assume they are already merged.

## Whole-blueprint implementation map

“Implemented” means the capability exists in the current product. “Partial” means a foundation or bounded pilot exists, while major blueprint scope remains. “Planned” means no integrated, validated capability was established in the latest repository audit.

| # | Chapter | Status | Current evidence and main gap |
| ---: | --- | --- | --- |
| 01 | Executive summary | Partial | Project summaries exist; the status record is being refreshed against current main. |
| 02 | Product vision and objectives | Partial | The global vision is documented; the live product remains centered on US equity research. |
| 03 | Competitive platform analysis | Planned | No completed, evidence-backed comparative analysis is recorded in the implementation status. |
| 04 | Complete feature inventory | Partial | 528 feature and coverage rows are maintained; registry presence is not proof of implementation. |
| 05 | Global securities universe | Partial | US issuers/listings and identity pilots exist; global resolution, cross-listings, and complete point-in-time validity remain. |
| 06 | Global economic intelligence | Partial | FRED and bounded NY Fed GSCPI exist; broad international macro coverage remains. |
| 07 | Financial data infrastructure | Partial | SEC and other connectors exist; rights, account-wide limits, production readiness, and consistent provider controls remain. |
| 08 | Database architecture | Partial | SQLite and Cloudflare D1 are used; a unified, production-ready global entity/data architecture is incomplete. |
| 09 | Data ingestion systems | Partial | SEC and bulk ingestion work; many approved sources are still only candidates or bounded checks. |
| 10 | Financial calculation engine | Implemented in part | Financial metrics and valuation calculations exist; full calculation coverage and point-in-time guarantees remain. |
| 11 | Quantitative screening engine | Implemented in part | Configurable research screens exist; global, survivorship-safe coverage remains incomplete. |
| 12 | Valuation and investment banking | Partial | DCF, industry models, and spreadsheet exports exist; broader investment-banking workflows remain. |
| 13 | Portfolio management and risk | Partial | Paper tools and selected calculations exist; full risk, historical universes, and validated backtests remain. |
| 14 | Corporate knowledge graph | Partial | Issuer and reviewed legal-party graph foundations exist; a unified graph and broad validated coverage remain. |
| 15 | Supply chain and exposure intelligence | Early pilot | Evidence-review plumbing exists. A named supplier relationship is not confirmed; no candidate should be shown as fact. |
| 16 | Equity relationship intelligence | Partial | Some issuer relationship foundations exist; ownership, index, people, and broad relationship graphs remain incomplete. |
| 17 | Maritime and port intelligence | Planned | No validated integrated maritime runtime is established. |
| 18 | Aviation intelligence | Planned | No validated integrated aviation runtime is established. |
| 19 | Commodity and cargo intelligence | Planned | No validated integrated cargo intelligence runtime is established. |
| 20 | Satellite and geospatial intelligence | Planned | Atlas planning exists; there is no validated integrated Atlas runtime. |
| 21 | News and event intelligence | Partial | News connectors and research views exist; a normalized platform-wide event engine remains incomplete. |
| 22 | Yelsky Brain AI architecture | Partial | Retrieval and optional AI routes exist; the private KAE/Brain service and orchestration are not deployed. |
| 23 | Specialized AI agents | Planned / early | Agent direction is documented; a complete operational agent set is not established. |
| 24 | Automated research workflows | Partial | Some refresh and automation workflows exist; the full blueprint workflows remain. |
| 25 | User interface and design system | Partial | Research dashboards and optional Terminal 2.0 shell exist; full terminal redesign and parity remain. |
| 26 | Terminal command directory | Partial | Existing commands plus KAE doctor exist; the full command system is incomplete. |
| 27 | API and developer infrastructure | Partial | Cloudflare infrastructure exists and a read-only Brain API contract is documented; the Brain API service is not implemented/deployed. |
| 28 | Data source registry | Partial, strong foundation | Source/access registries and validation exist; rights review and runtime enforcement still gate providers. |
| 29 | Licensing and legal considerations | In progress | Provider rights are tracked and gated; decisions remain dataset- and use-specific. |
| 30 | Security and data governance | Partial | Private storage and provider controls exist; shared D1 metering is not active, and deployment controls remain. |
| 31 | Testing and quality assurance | Partial | Python/JS/CI coverage exists; local browser validation and owner-library end-to-end checks remain open. |
| 32 | Infrastructure and operating costs | In progress | Free-first constraints are recorded; OCI account, region, cost ceiling, and deployment design are not confirmed. |
| 33 | Development roadmap | Partial | Blueprint phases and implementation plans exist; reconcile them with current main and the local-only branch. |
| 34 | Future expansion opportunities | Planned | Global markets, Atlas, and broader intelligence are documented as future scope. |
| 35 | Change management | Partial | Feature IDs and PR review provide controls; keep status and implementation evidence synchronized. |

## Next steps in dependency order

1. Reconcile local `master` at `a48ba1a` against current GitHub `main`. Git fetch from this workspace cannot authenticate; use the connected GitHub source or the owner's authenticated checkout. Preserve the local commit and compare before cherry-picking or pushing.
2. Run the KAE doctor from the current main checkout with the owner's private library path set. The earlier workspace did not contain the required Knowledge Library module or library, so private-corpus readiness is still unverified.
3. Complete the disclosed-relationship workflow check with fictional or explicitly reviewed evidence: review/export/import, rejection, repeat import, and effective-date cutoffs. Do not convert the Lucid/Panasonic or Solésence/BASF candidates into confirmed supplier claims without explicit supporting evidence.
4. Keep OpenFIGI live access disabled until provider rights, account-wide quota enforcement, secret handling, and field-level retention rules are resolved. Configure D1 only through the reviewed private Cloudflare setup.
5. After those gates, continue the product roadmap with reliable global issuer/listing identity and provenance, then evidence-backed exposure/equity graph coverage. Add physical-world Atlas feeds only after their rights and limits are verified.
6. Treat OCI as a later private deployment stage: establish account/region and a hard cost boundary first, then deploy a narrow read-only Brain pilot with backup, authentication, access, and rollback controls.

No paid access or production deployment is implied by these steps.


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
3. Configure the private D1 binding through the reviewed Cloudflare setup
   before enabling the gated Worker route. Then review the YELSKY quota scope,
   secret handling/redaction, current OpenFIGI enums and field-level input/retention
   rights. Keep the mapping policy disabled until those gates pass; the offline
   pilot does not establish historical FIGI assignments or legal listing validity.

Budget limitations: limits apply per stable policy ID per UTC day in one local
SQLite database. They do not meter other machines, manual account use, monthly
credits or byte quotas. Do not activate an endpoint until its full account and
transport limits are enforced. No public redistribution follows from a passing
sample or from a policy reservation.

Budget limitations: limits apply per stable policy ID per UTC day in one local
SQLite database. They do not meter other machines, manual account use, monthly
credits or byte quotas. Do not activate an endpoint until its full account and
transport limits are enforced. No public redistribution follows from a passing
sample or from a policy reservation.
