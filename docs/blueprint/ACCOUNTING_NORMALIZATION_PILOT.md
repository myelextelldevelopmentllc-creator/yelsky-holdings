# CORE-007 — Offline accounting concept normalization pilot

Scope: existing YEL-CORE-007, with CORE-008/009/012 temporal and provenance constraints. This is an additive, locally invoked SQLite pilot. It does not alter legacy financial_facts, metrics, screening, the UI, provider settings, or raw prices. No production migration or paid access.

## Contract

- Run the existing canonical entity migration first, then accounting.migrate. The fact API requires an existing issuer entity, never a ticker/listing or inferred cross-border identity.
- Each immutable fact carries source and filing/record IDs, standard, taxonomy namespace and version, case-sensitive tag, explicit dimension dictionary, instant/duration period and dates, original unit, currency and numeric text. Empty currency is an explicit nonmonetary declaration, not a substitute for unknown data. Unit/currency consistency and taxonomy authenticity require external source review; the pilot does not validate ISO membership or official taxonomy semantics. Numeric text is kept verbatim; upstream extraction must supply the fully reported amount, not infer a scale.
- Each rule is an explicitly reviewed mapping scoped to those same exact attributes, with a caller-selected mapping version, concept label, evidence link, reviewer and rationale. Rule changes are appended; use a new mapping version for a changed decision set. Version labels are not immutable release manifests yet.
- Source public availability, local first-known, observation and review timestamps are distinct, timezone-aware and ordered for this public-source-only pilot. Queries apply independent public and local cutoffs, including review. Raw revisions remain separate; no automatic restatement winner.
- Return mapped, unmapped or ambiguous and all eligible mapping candidates. A mapped result is a concept label only, not a declaration that every accounting treatment is equivalent. No unit scaling, FX, sign change, aggregation, dimensional collapse, reciprocal mapping, or latest-wins inference. Multiple eligible rules are ambiguous even if they have the same label.
- Migrations and writes use savepoints. Rollback removes only pilot-owned tables; it destroys pilot data, so back it up before operational use. Existing legacy tables remain intact.

## Acceptance and limits

Synthetic tests in tests/test_accounting.py exercise explicit GAAP/IFRS fixture rules, source/tag/version/unit/currency/dimension/period isolation, ambiguity, timestamp boundaries, review lag, restatement history, raw value retention, issuer-only attachment, replay and rollback. These fixtures are not verified real taxonomy crosswalks or external provider data. CI must pass on this PR and the final merge candidate. Registry status is not recertified before that evidence.

Still required: official taxonomy and dataset rights review, exact source extraction with context and scale lineage, versioned release manifests and revocation semantics, reviewed real crosswalks and accounting-treatment equivalence benchmarks, FX integration after its own gate, metrics/screen integration and end-to-end historical acceptance. No global coverage claim.

PR #108 is merged. This branch is rebuilt on that main checkpoint without rewriting history. The combined synthetic gate in tests/test_stage_one_integration.py exercises explicit issuer/instrument/listing links, lifecycle, corporate actions, accounting and direct FX conversion together, including missingness, independent knowledge cutoffs, legacy parity and reverse-order rollback. This is not full Stage 1 acceptance: raw/adjusted price reconstruction, return methodology and real reviewed source fixtures remain outstanding. The fixture conversion date is explicit and does not define a policy for flow or balance-sheet FX.
