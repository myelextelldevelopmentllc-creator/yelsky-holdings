# Quantitative stage-transition checkpoint and reviewed annual factors

29 November 2026. Scope: existing YEL-QUANT-019–024; Stage 2 preparation only.
The earlier reliability pilot #112 is merged at main a13efa531dc1f4d0290e0bcbe05b3f26c81eafb0.
Its exact-head CI 46338197143 passed. Rechecked current main, open #109
(accounting), #111 (price vintages), #113 (economic reference/vintages), #114
(total return), and their changed files. No overlap with this quant increment.
During development #113 merged at d85d4a925ffab7dd6dbaec9da9f867de3920c816.
Compared all six added economic files; no overlap. Recreated this increment
from that main without rewriting or deleting the original quant branch.
Parallel-chat retrieval provided no evidence of a separate completed quant
formula implementation; it cannot establish exhaustive coverage of unpushed work.

## Required checkpoint before each major quantitative stage

1. Fetch main and pin the exact SHA; check recent merged commits, all open PRs
   and available cross-agent handoffs/chats. Record overlap or unknown scope.
2. Review the Master Blueprint, existing registry IDs, foundation-first plan,
   current implementations and tests. Correct prior audit errors explicitly.
3. Verify previous increment's exact-head CI and current-base compatibility;
   do not treat offline acceptance as production acceptance.
4. Separate satisfied dependencies, synthetic-only tasks and blocked runtime
   tasks. Never duplicate work or change another workstream's owned files.
5. Implement on a fresh quant/ branch; review changed files and negative
   controls, run full existing CI, and document unresolved risks. Do not merge.
6. Stop at the next major stage boundary for another independent audit and
   duplicate-work reconciliation before advancing. No automatic promotion.

## Seven-finding reconciliation

| Finding | Verified position |
|---|---|
| Latest universe used historically | #112 synthetic dated issuer membership; real historical coverage and current legacy screen still gated |
| Incomplete historical factor replay | #112 input manifest and replay; this increment adds annual formula inputs/revisions and replay |
| Current classifications may leak | #112 requires caller-reviewed dated membership/category/sector/country; real dated classification lineage not established |
| Peer fallback ignores valid factor count | #112 factor-specific peer populations and explicit fallback; legacy scores unchanged |
| Country peer normalization missing | #112 explicit country and sector-country cohorts; real dated classification data gated |
| Insufficient missing explanations | #112 factor-level scoring reasons; this increment adds explicit annual formula exclusions |
| Nonconsecutive historical periods | Correction: research/metrics.py already selects adjacent annual period ends 330–400 days apart. Legacy calculate_factors assumes that loader contract. This increment adds independent exact fiscal-interval continuity and fixed-window checks, not a replacement accounting loader |

The existing run_screens function still selects the latest listing snapshot.
Never label a legacy screen as a validated historical backtest. No changes to
legacy scores or saved strategy versions are made while canonical data is
unfinished. The seven findings are therefore not seven production fixes.

## Method reviewed-operating-annual-v2

research/quant_annual_factors.py accepts caller-reviewed consolidated annual
records of a single issuer, explicit accounting/normalization basis, currency,
consistent scale, period start/end, fiscal-year label, evidence and immutable
revision ID. The caller must verify consolidated scope, consistent units and
flow/balance semantics. No taxonomy mapping, FX conversion or source retrieval
is performed. Select eligible revisions by latest public timestamp under
independent public and known cutoffs; equal latest timestamps are ambiguous.
Each approved input requires an explicit offset-aware review timestamp no earlier
than its local knowledge time and no later than the historical knowledge cutoff.
The bundle-scope attestation also requires an explicit review timestamp within
the knowledge cutoff; it does not substitute for review of each input revision.
Reject invalid annual chronology. Other basis/currency records do not enter
this series. Unreviewed records are not eligible; completeness attestation is
not independently verified.

Use exact contiguous inclusive intervals (330–380 days, including 52/53-week
years), consecutive fiscal-year labels and no missing years. Reject stubs,
gaps and ambiguous periods. The caller chooses exactly three or five annual
periods for consistency/stability, rather than silently shortening a window.
CAGR uses three or five complete fiscal-year transitions (four/six periods),
positive revenue throughout, and the number of fiscal transitions as exponent
denominator; this is a fiscal-period CAGR, not an ACT/365 day-count return.

18 factors: operating/gross/net/FCF margins, leverage, cash conversion,
return on end-period assets, asset turnover, cash/assets, capex intensity,
one-year revenue/CFO/FCF growth, three/five-year revenue CAGR, FCF consistency,
negative population standard deviation of operating margin, and estimated ROIC.
FCF is CFO minus nonnegative capex. True zero differs from missing. Denominators
must be positive; prior negative/zero FCF or CFO does not yield a meaningful
relative growth factor. Negative debt/cash/assets/liabilities/capex values
are withheld, not silently sign-flipped. ROIC uses NOPAT over mean current and
prior invested capital (debt + equity - cash), both positive, effective tax
rate 0–60%; no fallback to ending capital. This is an explicitly simplified
estimate, not a universally standardized ROIC definition.

Exact rational arithmetic for ratios and means; fixed decimal context (60
significant digits, half-even) for square roots and fractional powers. Round
at the declared 12-place output boundary (half-even); exact values and inputs
remain in the manifest. Peer scoring consumes the resulting decimal strings;
ties at this declared precision are expected. Factor method identity includes
basis and chosen history length, so heterogeneous windows/bases cannot share
a peer population accidentally. Each derived revision hashes exact source
records and factor identity, and carries input revision IDs and latest input
public timestamp and a derived known timestamp no earlier than either the
bundle attestation or any contributing record review. Separate annual manifest and deterministic replay
detect modified inputs/outputs. Preserve annual runs alongside score runs
for full lineage; passing observations alone does not include the entire
annual manifest. Missing formula reasons live in the annual run; the scoring
pilot treats unavailable observations as missing. A future adapter must
retain both reason layers and attest upstream source rights and coverage.

Valuation yields, event recency, specialist financials and historical returns
remain deferred. No market-cap/price, borrowing, accounting or FX mechanism
is modified. No runtime wiring, paid providers, visual redesign or registry
status changes.

## Acceptance

tests/test_quant_annual_factors.py adds twelve synthetic methods: hand-calculated
formula outputs, missing-year and stub rejection, separate temporal cutoffs,
restatement ambiguity, incompatible basis/currency, zero vs missing, invalid
denominators, ROIC capital requirements, window-version/decimal-context
independence, input tampering, delayed record review and delayed bundle attestation, and end-to-end scoring including an issuer
that subsequently delists. Run:
python3 -m unittest discover -s tests -p test_quant_annual_factors.py -v

The comprehensive existing interface-check workflow runs Python discovery,
registry, JavaScript and browser tests. Require exact-head success and recheck
main before review. A real dated source adapter, independent classification
history, rights-cleared fixtures, canonical accounting/FX/price acceptance and
legacy-vs-new score comparison remain release gates. Stop before advancing to
the next major stage; no automatic merge.

## Independent transition audit (before next major stage)

PR #116 original head 12adddddc8a25905ff9d98c599fd7d60cf8e27d5 passed
full interface CI 46339070066. Main d85d4a925ffab7dd6dbaec9da9f867de3920c816
was unchanged. Open #109/#111/#114/#115/#117 and available parallel-chat
handoffs were reconciled. #115 independently addresses temporal review gating
in core, not annual quant inputs; #117 covers European reference data.
No file overlap or duplicate quant implementation was found. Unpushed work
cannot be exhaustively verified. Existing sector_models.py is a valuation
scenario module, not specialist factor normalization; specialist data is gated.

Audit discovered the original annual pilot's boolean reviewed flag did not
encode when review happened. A later approval could therefore have been used
at an earlier historical cutoff. Corrected within #116 before merge; method
version advanced to v2. Separate negative controls check late review, invalid
review chronology, late bundle attestation, and derived known timestamp.
Original v1 CI does not certify the updated head; rerun comprehensive CI.
The already-merged #112 scoring pilot still relies on caller-attested dated
membership and classification and precomputed observation knowledge times;
it does not independently validate separate human-review timestamps. A future
strict integration adapter must enforce this before using real historical data.
No stage promotion, live screening, provider access, or automatic merge.
