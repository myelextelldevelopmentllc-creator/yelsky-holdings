# Reviewed issuer target allocation preparation

Stage 2 QUANT-020/024/025 and research shortlists QUANT-006. Both #152
and #154 merged with comprehensive CI. #114 merged with passing PR CI, but is a retrospective gross-return pilot;
#162 return-run lineage correction remains Core-owned and gated. This increment
never imports or modifies either core module.

The adapter binds complete replayed annual comparison records to the
accepted timing validator. It derives decision identity, cutoff timestamps
and both strategy configuration IDs from the verified comparison rather
than accepting caller-provided substitute signals. An explicit receipt pins
a hash of both strategy configurations, history window, shortlist limits,
allocation budgets and method; its knowledge and review must predate the
decision cutoffs. No strategy reoptimization within a schedule.

Conservative initial policy: positive long and short budget fractions,
combined gross budget at most one, fixed equal slots per side. Each selected
issuer receives signed side budget divided by the originally requested slot
count. Ties, conflicts, missing values and unfilled slots never cause automatic
redistribution. Outputs include planned gross/net exposure and unused side
budgets, not a cash balance or proof of market neutrality. Empty targets
are valid abstention. This is issuer-level research allocation only:
no listing selection, shares, actual holdings, orders, borrow, prices,
costs, delisting settlement, FX or realized returns. It cannot assume
that an issuer has an executable security. No broker connection.

Thirteen synthetic acceptance methods cover exact target weights, abstention,
conflicts, strategy/budget receipt pinning, review/execution cutoffs,
forged inputs, absent shortlists and output tampering. Complete research
and calendar manifests are audit-only; hashes are consistency checks,
not authentication. Caller approval and calendars remain unverified.
This does not prove real historical coverage or enforce access control.
Next: bind dated listing/security eligibility and actual execution evidence
after core acceptance; reconstruct positions, cash and costs only with
complete event coverage. No production activation, paid access or new IDs.

## Historical consumer boundary

The complete plan is audit-only: its manifest and run identities vary with
ineligible later inputs and additional decisions. `decision_target` fully
replays the plan, then selects one exact decision ID and projects its cutoff,
approved allocation policy, target weights and budget diagnostics, and the
attested calendar dates from decision through next session. Its target ID
hashes only this returned projection. It excludes full-plan and schedule
hashes, later decisions, unrelated calendar rows and raw observations.
Historical consumers must not receive the audit manifest. This is a data
shape boundary, not authenticated authorization; replay itself requires
audit access and does not establish completeness or true exchange sessions.
Regression controls cover late evidence, later decisions, reversed timing,
relevant calendar and allocation changes, unknown IDs, rehashed tampering,
and exact projected field allowlist. No execution, performance or production
coverage claims.
