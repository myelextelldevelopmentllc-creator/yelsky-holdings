# Unified reviewed annual strategy comparison (offline pilot)

Existing QUANT-019–024, descriptive research shortlists related to QUANT-006.
Initial main 375d5026eb639f9c02520dfe5069ac0c514b0090 includes accepted #123
and #147. Corrected #147 CI 46347774314 passed. Ten open PR file sets audited;
no overlapping scope. Coordination ledger #132 records ownership.

## Integration contract

The new wrapper reuses run_annual_research, replay_annual_research and
compare_runs. It compares two complete, replay-verified research runs only
when original roster, annual inputs (including full revision evidence and
review receipts), and history window match exactly. Nested annual calculations
must match as well. Same eligible score snapshot alone is insufficient:
a different ineligible financial record or a different review receipt may
otherwise disappear during projection. Both strategies remain independently
versioned. The existing comparator handles exact ranks, coverage intersection,
boundary ties, conflicts and no automatic backfill. This is descriptive
research, not trade execution or portfolio sizing.

Both outer runs remain in the audit manifest, including missing reasons,
source references and original receipts. The comparator's deterministic
inner run ID is retained without storing a third complete copy of its manifest.
Replay recomputes both research runs and the comparison, checking the whole
result, not just hashes. Caller attestations are not authenticated signatures.

## Historical decision boundary

decision_results verifies the complete run, then returns an allowlisted
projection of scores/ranks/coverage, shortlist diagnostics, strategy versions
and cutoff dates. It excludes original evidence, full manifests, annual
revisions and rejection counts. Even the outer audit hash is excluded:
ineligible future records alter the audit hash without altering eligible
decision results. The decision identifier hashes only the returned view.
No decision consumer should be given the audit object or its hash.
The projection is not security enforcement, cannot police caller-provided
labels, and does not guarantee timing/validation-error noninterference;
perform audited input validation outside historical decision consumers.

## Acceptance

Eight synthetic integration methods carry forward the six scenarios from
closed validation-only #134, now through the actual receipt-gated #147
pipeline. They additionally verify complete input equality even when projected
scores match, receipt equality, missing bundle and revoked classification
denominators, tie/conflict abstention, decision-view independence of later
reviews, deterministic permutation and replay/tampering. The old test-local
bridge is not promoted verbatim because it did not require a separate review
receipt. No duplicate production implementations. No provider calls, actual
data coverage claims, registry promotion or live activation.

Next: after this PR is accepted and current-base CI is green, audit Stage 1
canonical price/return coverage and remaining dependency PR #114 before
historical backtest preparation. Use separate synthetic signal-date and
execution-date validation; no realized return claim without evidenced prices,
corporate actions, currency, delisting, transaction costs and borrow inputs.

## Pre-acceptance decision identity audit

Different factor age thresholds, peer settings or weights may yield identical
scores under the same caller version label. The decision view now also pins
the defined scoring configuration for each side (explicit allowlist, excluding
arbitrary extra metadata), history window and shortlist limits. The decision
ID distinguishes different configurations even when rankings are identical.
One additional regression checks this and arbitrary metadata isolation. This
is exact configuration identity, not proof of when the strategy was designed;
backtests must separately pin strategy availability before signal time. Prior
CI 46348467365 passed all eight original tests; changed head needs fresh CI.
