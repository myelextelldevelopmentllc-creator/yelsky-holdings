# Reviewed issuer target allocation preparation

Stage 2 QUANT-020/024/025 and research shortlists QUANT-006. Both #152
and #154 merged with comprehensive CI. #114 remains an unmerged core
return pilot; this increment never imports or modifies its code.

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

Eight synthetic acceptance methods cover exact target weights, abstention,
conflicts, strategy/budget receipt pinning, review/execution cutoffs,
forged inputs, absent shortlists and output tampering. Complete research
and calendar manifests are audit-only; hashes are consistency checks,
not authentication. Caller approval and calendars remain unverified.
This does not prove real historical coverage or enforce access control.
Next: bind dated listing/security eligibility and actual execution evidence
after core acceptance; reconstruct positions, cash and costs only with
complete event coverage. No production activation, paid access or new IDs.
