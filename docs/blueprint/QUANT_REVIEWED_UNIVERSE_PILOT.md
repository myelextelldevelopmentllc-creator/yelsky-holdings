# Reviewed peer-universe scoring pilot

Scope: YEL-QUANT-019, 021, 022, 023, 024; Stage 2 offline preparation.
Initial main: 6bb7950e31cd76c0801eb2985930c9e47c4fa8e7.
Previous quant #112 merged; #116 corrected annual method head
9b1fd1781cb24036b1269d9c7358725fede41216 passed full CI 46339606611
but remains a separate PR. No dependency on or modification of its files.
The latest main added only three global geography-audit files in #119.
Open #109, #111, #114, #115, #116, #117 and #118 were checked by file
list before choosing this independent increment. No overlapping files.
This checkpoint cannot establish the state of unpushed/unreported work.

## Independent audit and boundary

The merged exact midrank pilot in research/quant_reliability.py consumes a
caller-attested universe, current projected membership/classifications and
public/known factor timestamps. It intentionally does not independently date
classification evidence or a human review. A public observation retrieved
before a decision but reviewed afterward could therefore be passed to it
without a review gate. Also, a missing roster member could silently narrow
the purported historical universe, since there is no explicit roster
reconciliation. Current main's legacy screening is unchanged and remains
unsuitable for verified historical backtests.

Core agents own identity, listings, corporate actions, accounting, FX, price
vintages and canonical review timing. Global agents own country references,
geographic namespaces and source-rights work. This increment owns only a
synthetic quantitative scoring input contract. It imports the existing
midrank calculation without altering its method or saved results. It does
not create a competing canonical registry, ingest, classify, resolve, link,
or infer any real security, issuer or country.

## Contract and methodology

research/quant_reviewed_universe.py requires an explicit, nonempty, complete
reviewed issuer roster (IDs and evidence rows must match exactly), an
attestation version and evidence, UTC-bounded decision date, and independent
public/known cutoffs. Each roster issuer must carry a reviewed membership
interval valid on that date; invalid or unavailable membership aborts rather
than silently shrinking the denominator. This only checks internal consistency
of the supplied roster; it cannot discover missing real issuers or verify
the attestation. Later delistings do not remove an issuer from an earlier
reviewed roster. Open interval end means attested continuing membership;
it must not represent an unknown end.

Classification is separate from membership: explicitly chosen classification
scheme, dated half-open validity interval, revision, evidence, business category,
sector and country. Public <= local known <= review chronology is required in
this deliberately conservative contract. Review must be no later than the
local knowledge cutoff, and public availability no later than public cutoff.
Compare offset-aware instants, not strings. Choose latest eligible public
revision under the requested scheme; same-timestamp candidates are ambiguous.
Never guess country or use a later classification. An unavailable classification
remains in the roster with an exclusion and a reason. Null sector/country
cannot participate in that geographic cohort; fallback is still an explicit
strategy choice. This uses a single reviewed combined classification scheme;
no inference from nationality, listing venue, currency or issuer domicile.

Factor observations independently require evidence, unique revision,
method, period end, public and known timestamps, review status and timestamp.
Future periods, unreviewed records and records outside either cutoff cannot
enter peers. Impossible chronology (including release date before period end)
and duplicate revisions raise an error, even if supplied records are not
eligible. Earlier valid reviewed revisions remain eligible while later
revisions await review. Project review timestamp into the existing scorer's
known field, retain original inputs and rejection counts in an outer manifest.
The scorer continues to own factor-level valid peer denominators, explicit
fallback, missingness, weight coverage, exact ranks and clipping. The outer
run preserves roster, classification and scoring counts separately. Unavailable
classifications are not counted in valid peer populations; this is a visible
coverage gap, not evidence of missing real-world membership.

Both exact scoring and outer evidence manifests are deterministic and
replayable; input order is canonicalized, modified results are rejected.
This is not an authenticated archive or proof of source rights. Full
audit manifests may contain future/ineligible supplied evidence; never pass
them to a decision engine or claim that the entire manifest was historically
visible. Audit counts are not inputs to the scores. No execution, price
reconstruction, portfolio sizing, real classification or factor ingestion.

## Acceptance and stage checkpoint

Ten independent synthetic unittest methods exercise roster completeness,
later delisting, future/expired/ambiguous classification, explicit country
fallback, classification scheme isolation, delayed review/public availability,
offset and fractional-second cutoff boundaries, invalid chronology, duplicate
evidence revisions, and replay integrity. Run:

    python3 -m unittest discover -s tests -p test_quant_reviewed_universe.py -v

New research file triggers existing comprehensive interface-check CI with
registry, Python, JavaScript and Playwright checks. Require exact-head CI
and repeat current-base and overlap checks before owner review. No new IDs,
paid access, provider calls, registry status upgrades, design changes or
automatic merge. No production activation. Canonical dated identity/roster,
classification lineage, source rights, complete accounting and historical
price gates still apply. Stop before advancing to a major stage and repeat
the documented quantitative transition audit.

## Independent audit: revision-first classification method v2

29 November 2026. Main at audit start:
21d8c8fb7898e62a0f40a103002ab5e8a846dce0. #122 merged, #123 exact-head
CI 46341496739 passed, #116 remains open and requires base revalidation.
Checked changed paths of all eleven open PRs (#109, #111, #114–#118,
#123–#126). No overlap with this quantitative-only correction. Unified
annual-factor-to-strategy replay integration is deferred until #116/#123
are accepted; no duplicate or stacked PR for that integration is created.

The v1 selector tests interval validity before selecting an eligible latest
revision. This can resurrect a superseded open-ended classification if a
newly reviewed correction closes its interval before the decision date or
moves its start beyond the decision date. A synthetic regression reproduces
this defect in v1 and verifies that v2 excludes the issuer from classified
peers while retaining it in the attested roster.

The explicit method argument REVISION_METHOD (reviewed-peer-universe-v2)
requires a stable classification_id on each supplied classification revision.
The ID identifies a logical classification interval within issuer and scheme,
not a country code, canonical identity or inferred sequence. For the chosen
scheme, enforce public/knowledge/review cutoffs, select latest eligible public
revision inside each lineage first, then test its effective interval.
Equally timed latest revisions are ambiguous; conservatively withhold the
issuer even if a disputed revision appears inactive. Two independently
active lineages are also ambiguous regardless of release ordering. Adjacent
half-open intervals are valid. Delayed reviews cannot retroactively change
an earlier decision. Different schemes do not supersede one another.
Original evidence is retained in the manifest, and selected lineage/revision
and exclusion counts/reasons are visible. Upstream must attest correct
lineage IDs, complete revisions, source rights and historical classification
coverage; this does not create or resolve a canonical registry.

Preserve existing v1 interface/default and exact replay for already-created
synthetic artifacts. New integration must explicitly select v2 and may not
use v1 for validated historical classification. Replay dispatches by the
manifest's immutable method; v1 results are not silently recomputed as v2.
Nine regression test methods cover closed/reopened boundaries, delayed review,
future effective start, adjacent and overlapping intervals, equal-release
ambiguity, scheme isolation, required lineage, legacy replay and deterministic
v2 replay. Run python3 -m unittest discover -s tests -p
 test_quant_classification_revisions.py -v (on one shell line).
No core data files, global registries, saved strategies, provider calls,
production activation, paid access, or automatic merges. Exact-head full CI
and current-base reconciliation required; unpushed parallel work cannot be
exhaustively verified.

During implementation #126 merged. Compared all five changed global paths;
no overlap. Recreated the correction from main
7c57c05029d7e4dad81065534a4db32aa2184f1b without deleting the old branch.

A second concurrent change merged #109; compared six additional commits and
four accounting paths. No overlap. Final base at reconciliation:
1e7abc46851810366c704d35c19f0e25ecd360c7.

## Revocation safeguard (same PR, pre-acceptance)

A closed interval alone cannot express withdrawal of an entire erroneous logical
classification. V2 now accepts an optional status of active (default for prior
inputs) or revoked on each classification revision. A reviewed revocation is a
whole-lineage withdrawal, not a delisting or a statement about the issuer's
actual business. It follows identical public, local knowledge and review gates
and latest-release selection. Retain valid interval metadata for schema audit;
the revoked revision never supplies a classification, irrespective of that
interval. Do not resurrect superseded records. Another independently active
lineage may supply classification; explicit later reviewed active revision may
reinstate the withdrawn lineage. Equally timed active/revoked revisions remain
ambiguous. Unknown statuses fail closed. V1 remains legacy replay only; v2
inputs without status retain their existing outputs and replay behavior.
Four additional synthetic regressions cover revocation, delayed review,
lineage isolation/reinstatement, equal-release disputes and invalid status.
No canonical classification or exposure-store changes, no live activation.
Reconcile the existing #129 PR (not a duplicate PR) against pinned main
48e888cde84ed9f845aea18325b6e66f4e22c895; previous combined #134 CI passed on prior exact heads, but its
result is not fresh evidence for this changed head. Revalidate before merging.
