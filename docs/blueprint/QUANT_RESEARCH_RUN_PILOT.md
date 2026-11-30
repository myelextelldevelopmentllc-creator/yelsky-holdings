# Unified annual quantitative research run (offline pilot)

Scope: existing YEL-QUANT-019–024; Stage 2 preparatory work. Initial main
227056e0f84371679e4918afcbe2999dd6b4f34c includes #112, #116, #122, #129
and CI trigger correction #137. #129 exact-head CI 46346263944 passed.
Nine open PR changed-file sets inspected before work; no overlapping paths.
Coordination ledger #132 records scope. #123 strategy comparison remains
a separate dependency, not imported or modified. Prior combined validation
#134 is closed unmerged; its six tests are preserved for later promotion
when both prerequisites are accepted. This increment does not reproduce that
comparison module or activate any runtime path.

## Contract

research/quant_research_run.py composes the existing annual formula engine
and revision-aware reviewed-universe v2 scorer. It requires a nonempty exact
reviewed roster, explicit three- or five-year annual history configuration
and an annual-input mapping covering every member exactly. Explicit null
means no annual bundle and retains the issuer in the roster; omission or
extra issuers are errors. A supplied bundle must match the issuer, decision
day and both cutoff instants. Externally supplied nonempty factor records
are forbidden; only the annual engine's factors can enter this pilot.
Unsupported factor names fail closed; differing methodology versions remain
explicit scorer exclusions. No imputation or replacement of unavailable
inputs. Existing strategy weights, peer scopes and score logic remain intact.

A non-null input includes the reviewed annual bundle and a separate caller-
supplied derived-run review receipt containing the exact annual run ID,
review timestamp and evidence reference. The receipt must match the actual
recomputed run and cannot predate the latest contributing review or bundle
review, nor exceed the local knowledge cutoff. This is a conservative
approval contract, not an authenticated reviewer identity, source-rights
clearance, or proof that the caller supplied truthful times and complete
records. A change to the full annual manifest (even an ineligible record)
requires a newly pinned receipt; it cannot be silently reused. The adapter
does not invent approval times. Derived factor observations carry the review
receipt's evidence and review timestamp; public timestamps remain those of
the underlying formula inputs. The existing reviewed-universe v2 selection
enforces classification history, revocations, interval conflicts and roster
eligibility. A revoked or unclassified member remains in the denominator
report, but is not included in classified scoring peers.

## Provenance and replay

Return the original annual runs, nested reviewed scoring run, and a per-issuer
provenance map containing annual run ID, review receipt, formula-level missing
reasons, scorer missing reasons/exclusions and classification evidence audit.
Keep both levels of missingness; no single generic reason overwrites the
other. Outer manifest pins the complete input roster, annual inputs/review
receipts, history window and strategy. Stable issuer/classification/revision
ordering and exact JSON hashing support deterministic replay; replay
recomputes the whole pipeline and rejects altered input or output.
Hashes provide consistency checks, not signatures or a secure storage
authorization boundary. Full manifests may include later/ineligible input
records; do not expose them to a decision-time model or assume redistribution
rights. Missing bundle is explicit caller status, not independently verified
lack of a filing.

## Acceptance and next steps

Nine synthetic regression methods cover exact source revision lineage,
missing bundle versus missing formula, classification revocation, roster
reconciliation and injection, review pin/time validation, issuer/cutoff
mismatch, delayed review, method isolation, order independence and tampering.
Run python3 -m unittest discover -s tests -p test_quant_research_run.py -v.
Full exact-head CI and current-base verification required. No real data,
canonical identity/accounting/FX/price adapter, providers, paid services,
database, UI, registry promotion or automatic merge.

Once #123 is accepted, compose two independent annual research runs using
the same inputs and review receipts and pass the nested scoring runs to
compare_runs; preserve the outer run IDs and compare only identical eligible
snapshots. Promote the previously validated combined tests on accepted main
without merging #134. Real source rights, canonical historical coverage,
review authenticity and data quality remain prerequisites for production and
backtesting. Repeat the required stage-transition audit before activation.

## Pre-acceptance temporal audit

A competing reviewed revision can make the latest annual year ambiguous,
producing no factor observations. Checking emitted factors alone then permits
an approval earlier than the review that caused the missing result. The
receipt floor now conservatively includes every eligible same-basis and
same-currency record review, even if superseded or no value is emitted, plus
the bundle and emitted-factor bounds. Later, incompatible or unreviewed
records cannot move that floor. Two additional synthetic regression methods
cover missing-result approval and ineligible revision isolation. This is a
conservative bound, not proof that a historical caller actually reviewed the
full manifest. Prior CI passed all nine original tests; fresh CI required.
