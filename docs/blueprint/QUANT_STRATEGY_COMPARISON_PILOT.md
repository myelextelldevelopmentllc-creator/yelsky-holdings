# Frozen-snapshot quantitative strategy comparison pilot

Scope: existing YEL-QUANT-020, 023, 024 and 025; synthetic research shortlist
mechanics relate to YEL-QUANT-006, not a production short-candidate service.
Stage 2 offline preparation. Initial main:
6bb7950e31cd76c0801eb2985930c9e47c4fa8e7.
The corrected #116 and #122 heads passed comprehensive CI 46339606611
and 46341030594 respectively but remain separate work packages.
This implementation requires only merged #112 and does not depend on either
open PR. Audited main and all ten initially open PR changed-file sets
(#109, #111, #114–#118, #120–#122); no overlap with these new files.
No evidence of another equivalent backend implementation was found in the
accessible repository. Unpushed agent work cannot be exhaustively inspected.

## Method and boundaries

research/quant_strategy_comparison.py adds a deterministic two-strategy
comparison using the existing merged exact midrank scoring engine. It does
not modify factor formulas, classification, peer cohort selection, strategy
versions, missing-data policy, prices, identity or accounting infrastructure.

Both strategy runs must replay successfully and use identical complete
canonicalized input snapshots, including issuer evidence, factor revisions,
cutoffs and universe version. Even an unused factor change invalidates
cross-run comparison. This deliberately strict contract prevents accidental
comparison of different vintages or universes. It does not verify a real
historical universe independently: the underlying merged pilot relies on
caller-attested inputs. The review-gated adapter in #122 and annual formula
pilot #116 are deliberately not imported or duplicated here.

The output preserves all issuers, including those excluded by either strategy.
Report each strategy's scored count, intersection, exclusive counts and
neither-scored count; common share of universe and Jaccard similarity of
scored sets have explicit nulls when undefined. Scores and original ranks
remain unchanged. Compute competition ranks separately on the common scored
population without recomputing factor percentiles or changing their peer
denominators. Common rank change is left rank minus right rank (positive
means improved right-side rank). Mean absolute common rank change is an exact
fraction, or unavailable for an empty intersection. These statistics describe
rank displacement and coverage, not investment performance, correlation,
expected return or proof that different scoring methodologies are economically
comparable. Compare the component evidence in the underlying run manifests
before interpreting differences.

Optional research shortlists require an explicit left long and right short
strategy and positive integer maximum candidate counts for each. Each
strategy already declares factor directions; select high research scores
on both sides, not automatically invert short-side scores again. Use each
side's own eligible population rather than force both to the intersection.
All members of a tied score group may be included if the full group fits.
If a tie spans the selection boundary, abstain on the entire boundary group;
issuer ID is a display order, never a selection tiebreaker. If an issuer is
selected by both strategies, remove it from both, report the conflict and do
not automatically backfill. Preserve unfilled slots and eligible counts.
These are research candidates, not a portfolio. No borrow, short availability,
liquidity, fees, risk, allocation, execution or market-neutrality claims.

Outer content-addressed comparison manifest contains both exact replayable
score runs, the comparison method and optional limits. Verify the digest and
recomputed outputs on replay. The manifest is not a signature, authenticated
archive or permission to distribute evidence. It can retain supplied future
or cutoff-ineligible input records; do not feed such manifests directly into
a historical decision model. Full financial-formula-to-reviewed-roster-to-score
lineage integration remains deferred until #116/#122 are accepted and their
interfaces reconciled. No database, provider, UI or production changes.

## Acceptance and release gates

Ten synthetic unittest methods cover opposite factor directions, exact
common ranks, differing eligibility, undefined ratios, score ties at and
within selection limits, overlapping signals, identical-snapshot enforcement,
invalid shortlist configuration, replay tampering and order independence.
Run:

    python3 -m unittest discover -s tests -p test_quant_strategy_comparison.py -v

Require comprehensive exact-head interface CI and a fresh current-base
comparison. Existing registry status labels are unchanged. Real source rights,
canonical universe/financial/classification coverage, review gates and
historical price reconstruction remain prerequisites for live strategies and
backtesting. No new IDs, paid APIs, automatic merges or deployment. Repeat
the mandatory stage-transition audit before advancing beyond offline preparation.

## Current-base reconciliation

During this increment #120, #121 and #122 merged; compared eight additional
commits and all eleven affected paths with no overlap. Recreated this branch
from main 21d8c8fb7898e62a0f40a103002ab5e8a846dce0 without rewriting the
original branch. #116 remains separate. #122 is now merged but its review-gated
adapter is deliberately not coupled to this independent comparison pilot.
