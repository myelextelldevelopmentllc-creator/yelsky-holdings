# Foundation-first execution overlay — 29 November 2026

This overlay incorporates the owner's reconciliation recommendations into the
existing Master Blueprint and supersedes the older next-step ordering only.
It preserves all 528 registered requirements and 224 source/access records.
No new feature IDs, paid access, secret disclosure, production deployment,
or automatic merges. Existing validated interfaces remain supported.
The 90-day horizon is a prioritization window, not a delivery promise.

## Verified starting point

Main audited at `c5a65e3ed4dbf9d2c076a8916b28b1aba20782f8`, merging PR #97.
PRs #95 and #96 are merged; [CI run 46229260503](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/46229260503)
passed. Their economy workbench uses local, rights-cleared imports; automatic
ingestion, full global coverage and sovereign scoring remain unverified.
PR #98 supersedes #92. Its [CI run 46231995909](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/46231995909)
passed against base `770ae27556487bc2cf8310bb649eb3322e7913d4`; validate against
current main before merging. PRs #93 and #94 remain open and require current-base
review. The owner’s local `a48ba1a` commit is not present on GitHub; back it up
from the authenticated checkout before integration.
Registry counts at this checkpoint: 528 unique features, 224 unique sources;
status labels: 347 planned/unverified, 85 partial/repo evidence untested,
56 owner-approved/runtime unverified, 2 owner-approved/access deferred,
22 owner-approved/access and rights unverified, 16 owner-approved/access and
rights gated. These are existing registry labels, not audited completion counts.
Historical 223-source proposal counts remain historical, not current totals.

## Stage 0 — Protect, reconcile and make CI authoritative

Owner checkout: run `git cat-file -t a48ba1a`, then
`git branch backup/local-a48ba1a a48ba1a` (if branch does not already exist)
and `git push origin backup/local-a48ba1a`. Verify remote SHA with
`git ls-remote --heads origin backup/local-a48ba1a`. If local branch exists,
inspect its SHA; never reset or force-push. Compare the protected commit to
main and selectively integrate reviewed changes on a new branch.

Owner repository administration: require PR, independent owner approval where
supported, passing required checks, current-base validation or merge queue if
available, and prohibit branch deletion and force-push. Check private-repo
plan entitlements; if settings unavailable record the blocker, do not claim
enforcement. CODEOWNERS identifies actual GitHub users/teams with write access,
not AI agent names; owner confirms directory responsibilities. Use separate
agent branches/worktrees and a coordination ledger for ChatGPT/Claude scope.
Avoid self-approval workarounds. No rule changes without explicit owner consent.

Before additional product PRs, revalidate #98 (the replacement for #92) against
current main, then #93, then #94, one at a time. Prefer merging current main
into a PR branch or a fresh replacement branch (no force push), review diffs
and conflicts, and run the full Python suite, registry validator, JS and all
Playwright workflows. Verify CI on the actual merge candidate and on main after
each merge. Do not merge both #92 and #98. Do not assume older green checks
remain current, duplicate commits, or bypass a failing check.

JS isolation: mandatory strict IIFE or ES module for new code. Incrementally
migrate inlined scripts to ES modules after preserving route/storage/export
parity; no sweeping rewrite. Add ESLint no-undef/no-implicit-globals with
explicit environment and narrowly scoped legacy exceptions; pin dependency
versions, no paid tooling. Browser test checks pageerror and console errors
from app code; distinguish explicit expected failures, never blanket-ignore.
Negative control injects deliberate duplicate declaration or leaked renderer
and proves failure. Verify 320/390/desktop widths with populated data.

Registry: extend existing research.registry_validation and reuse existing
"Audit evidence" column. Generate current feature/source/status totals from
CSV using csv.DictReader; machine-owned summary block in both DEVELOPMENT_STATUS
and MASTER_BLUEPRINT, with check mode and drift regression. Preserve historical
counts as dated history. Link each non-planned status to verifiable code/test
or CI evidence; downgrade unsupported claims or label unverified, never invent
links. Freeze new permanent feature IDs until P0 acceptance below.

Stage 0 release gate: backup visible or explicitly blocked, current-base and
main full-suite evidence, branch protection verified or explicit owner blocker,
registry drift check and isolated module negative test. No false green status.

## Stage 1 — P0 canonical financial data, separate reviewable PRs

Extend existing SQLite entity/listing/OpenFIGI/GLEIF pilots; do not create
competing master or destructively replace legacy IDs. All migration PRs include
fixtures, reversible migration/rollback, idempotence and legacy parity.
1. CORE-001/005: typed legal entity, instrument, listing identities (not one
   flattened row); dated, scoped identifier assignments with evidence.
   CIK/LEI identify legal entities, FIGI/ISIN identify instrument levels;
   distinguish FIGI composite/share class/listing, never infer equivalence.
2. CORE-003/004: immutable observations plus evidence-backed listing lifecycle
   intervals, half-open dates and explicit unknown bounds. Absence in a snapshot
   is not delisting. Handle ticker reuse, share classes and cross-listings.
3. CORE-013: versioned dated corporate actions; split/dividend/merger types and
   effective/announcement dates, separately stored adjustment factors and
   methodology; raw prices unchanged; total-return versus split-only distinct.
4. CORE-006: dated FX quotes, base/quote, fixing timestamp, rate provenance,
   original currency and value preserved; record conversion rate/version,
   never forward fill or silently mix PPP/market and reporting currencies.
5. CORE-007: versioned GAAP/IFRS mappings with taxonomy/source, period basis,
   currency, units and mapping rationale; show unmapped and ambiguous concepts.

CORE-008/012 temporal contract is cross-cutting from first migration, not a
later retrofit: valid period/effective interval, source availability timestamp
and actual first ingestion/observation timestamp stored separately. SEC
acceptance is public filing availability (when trustworthy and timezone
resolved), not proof of local ingestion. Explicit as_of_public and as_of_known
semantics or documented equivalent; retain raw source timestamps and revisions.
Append restatements instead of overwriting. Replace next-calendar-day rule
only after acceptance-time coverage, missing timestamp fallback, timezone
and market-session boundary tests; preserve conservative fallback with label.
Stage 1 gate: synthetic and permitted dated fixtures reconstruct identity,
listing and raw/adjusted prices for retained/evidenced dates; before/after
restatement queries differ correctly; no lookahead. Unknown historical
coverage remains unknown. No claim to reconstruct every arbitrary past date.

## Stage 2 — Identity, graph and quant reliability

CORE-005/010: version a manually reviewed benchmark of ~300 identifier pairs,
including positive/negative cases, share classes, reused tickers, cross-listings,
name changes and hard negatives. Group splits by entity to avoid leakage;
record precision/recall, abstention, coverage and errors. Proposed target
>=99% precision for auto-link-eligible cases and report recall; review default
until sufficient held-out evidence and owner approval. Exact identifiers are
not permission to merge distinct entity levels. Re-run benchmark in CI.

EXPOSURE-005: distinguish confirmed/rejected/pending/unsearched and no
relationship disclosed in reviewed sources. Count observed edge density per
company and document coverage denominator; expected-edge estimate only if
validated benchmark, never fabricate an expected supplier count. NLP extraction
requires ~100 hand-labelled filing passages (including negative passages),
held-out precision target >=95% for candidate generation, recall and abstention
report, review before confirmation. Evidence revocation, dated cutoff and
provenance mandatory. Extend existing relationship review, not replacement.

QUANT-019–024: version factors, weights, normalization, sector/country cohort,
coverage, missingness, outlier clipping and tie rules. Winsorize at 1st/99th
percentiles as proposed experiment; rank-only clipping changes ties, so compare
old/new on held-out fixtures. Minimum peer count and explicit fallback or
unavailable status; separate sector-specific banks/insurers metrics; historical
scores reproduce from immutable version and eligible observations, no
survivorship/lookahead. Preserve existing saved strategy versions.

## Stage 3 — ECON and international equity data, not new standalone dashboards

Country registry: dated ISO codes, territories, aggregates and membership
history, source-specific aliases with evidence; no sovereignty inference.
Observations have indicator definition/version, annual/quarterly period,
release vintage, retrieval, unit, scale, currency/PPP basis and source rights.
Migrate local workbench to authorized persistent inputs only after rights,
cost and provenance gates. Existing import remains supported.
Separate economic strength/sovereign credit, currency risk and recession risk;
do not combine into an unexplained score. Percentile cohort includes valid
observations only; report count, denominator, missingness and vintage. Validate
on crisis windows (Greece 2010, Argentina 2001) and normal held-out periods,
use only data available at each historical cutoff; report false positives and
coverage, no prediction claims. Do not tune to those two crises alone.
Then international issuer/financial pilot one jurisdiction at a time; UK/Japan/
Korea candidates subject to verified rights and identity/accounting gates.
No artificial universe cap; no claim of complete world coverage.

## Stage 4 — Brain security, operations and deployment gates

Security baseline starts in Stage 0 and continues throughout. Threat model
covers secrets, provider requests, D1, private library, account separation,
backups, export, untrusted data and permissions. No credentials in Git/logs.
Read-only typed Brain tools with allowlist, provenance and bounded execution;
treat ingested text as untrusted data, delimit it in prompts, never grant
instructions authority; enforce tool permission server-side, not prompts alone.
Injection fixture tests no tool invocation/side effect from source directives;
~50 cited questions including unanswerable cases; freeze evaluation set,
measure citation support, answer correctness, abstention, leakage and cost
before changing prompts or model. Human-reviewed baseline and thresholds
before live use. Local models preferred; specific checkpoint licenses reviewed.
Run KAE doctor in authenticated checkout against private library (aggregate
output only), then review OCI region, cost cap, authentication, rollback and
backup before any private service. Never deploy without separate approval.

Operations: per-source last successful ingest, expected cadence, last attempt,
staleness and reason; no false fresh from failure. Data dictionary covers type,
units, scale, currency, source and nullable fields. Backup/restore drill into
isolated destination, integrity checks and row/hash counts, document RPO/RTO;
no production overwrite. Privacy review for personal board/workforce data:
purpose, necessity, retention, removal request handling and downstream deletion;
avoid non-public personal information; legal review before publication.
Atlas runtime deferred until equity and macro acceptance plus source-specific
rights, safety, cost and retention review. Preserve Atlas roadmap and fixtures.

## Architecture decision triggers (proposed, measure before changing)

Keep SQLite and existing D1 architecture until actual workload measurements
justify change. Evaluate (not automatically migrate) if SQLite file exceeds
10 GB, indexed canonical lookup p95 exceeds 250 ms, representative screen p95
exceeds 2 seconds, or sustained writer lock failures exceed 1% over a 7-day
measurement window despite indexing/batching. For D1 use observed quota,
storage and latency limits for the actual free plan; review at 70% of any
verified hard quota or sustained p95 above 500 ms after optimization.
Record sample size, hardware, workload, cache state and baseline. Benchmark
alternative locally, cost/rights/security review, migration and rollback
plan, owner approval; no automatic paid tier or provider fallback.

## Next 90 days: existing-ID shortlist (30)

This table is the scheduling overlay, not a change to feature status or
permanent priority labels. Add a machine-readable registry planning-window
field in the registry automation PR after checking all readers. Keep other
498 IDs unchanged and planned. The larger blueprint remains intact.

| Existing ID | Focus |
| --- | --- |
| YEL-CORE-001 | Universal entity registry |
| YEL-CORE-002 | Global issuer and security discovery |
| YEL-CORE-003 | Exchange and listing registry |
| YEL-CORE-004 | Historical and delisted securities |
| YEL-CORE-005 | Identifier mapping CIK LEI ISIN FIGI |
| YEL-CORE-006 | Currency and FX normalization |
| YEL-CORE-007 | IFRS GAAP mapping |
| YEL-CORE-008 | Point-in-time data |
| YEL-CORE-009 | Source provenance and licensing |
| YEL-CORE-010 | Coverage and quality scoring |
| YEL-CORE-011 | Ingestion scheduling and retries |
| YEL-CORE-012 | Data revision history |
| YEL-CORE-013 | Corporate actions |
| YEL-CORE-018 | Provider request budgeting |
| YEL-UI-021 | Feature parity validation |
| YEL-UI-027 | API Control Center |
| YEL-QUANT-019 | Multi-factor scoring |
| YEL-QUANT-020 | User strategies |
| YEL-QUANT-021 | Factor percentile normalization |
| YEL-QUANT-022 | Sector and country peer ranking |
| YEL-QUANT-023 | Screen exclusions and explanations |
| YEL-QUANT-024 | Historical factor snapshots |
| YEL-MACRO-001 | Country profiles |
| YEL-MACRO-002 | Country comparison |
| YEL-MACRO-003 | Economic screening |
| YEL-MACRO-036 | Economic vintages |
| YEL-MACRO-037 | Country scoring |
| YEL-EXPOSURE-005 | Relationship evidence |
| YEL-BRAIN-021 | Data validation |
| YEL-BRAIN-024 | Tool execution and audit logs |

## Terminal credibility and workflow extension

See [Terminal credibility, workflow and analytics extension](TERMINAL_CREDIBILITY_AND_WORKFLOW_PLAN.md) for owner-requested feature scope, verified registry mappings, acceptance tests and sequencing. Prioritize lineage/field catalog, reference datasets, quality quarantine, source health and reproducible queries; defer live Excel formulas, broader market analytics and collaboration behind the appropriate gates. The existing 30-ID shortlist and new-ID freeze remain unchanged.

## Explicit deferrals

No new Atlas runtime, new IDs, blanket API activation, forced framework rewrite,
unreviewed AI execution, sovereign score release, or deployment until the
respective gates. Existing ECON UI and US equity product remain available.
The next code increment is integration/CI recovery, followed by canonical
entity/identifier schema. This document is planning, not implementation.
