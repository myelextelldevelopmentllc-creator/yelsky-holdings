# Historical signal schedule preparation (offline)

Stage 2 QUANT-024 / accounting lag-control groundwork. Before historical
performance evaluation, #152 decision integration must be accepted and the
core owner must reconcile #114 (gross ex-date dividend reinvestment) to main.
#111 raw price vintage pilot is merged. #114 remains draft; its retrospective
return convention is not an execution fill or net trading P&L. Do not modify
core modules. No claim of backtest performance or production readiness.

This independent pilot validates a caller-attested, bounded UTC calendar of
explicit open/closed days, one fixed strategy configuration identity, and a
sequence of after-close or closed-day research decisions. Each decision's
public and local knowledge cutoffs must be no later than the decision instant;
calendar publication/review and strategy knowledge/review must already be
eligible. Require exact next covered session opening strictly after decision;
no same-close execution, skipped open sessions, overlapping pending signals,
duplicate identities, implicit missing calendar days or unsupported overnight
sessions. No fallback to current calendar or automatic fill assumptions.

Strategy config and decision IDs are caller-provided SHA-256 strings only:
this module does not authenticate their content or bind them to #152. Future
integration must verify both actual strategy and decision manifests and review
receipts before accepting them. Calendar evidence and completeness are caller
assertions, not independently validated exchange records. Restriction to
single UTC-day sessions is deliberate; international session calendars need
a later version. Calendar is frozen and reviewed before each decision;
unexpected closures or corrections require explicit new reviewed evidence
and a separately modeled execution failure, never retroactive fills.
Schedule contains no prices, holdings, returns, commissions, borrow or FX.
Run hashes and replay are integrity checks, not signatures.

Eight synthetic regression methods cover weekend closure, completeness,
late knowledge/reviews, skipped/same-close execution, strategy identity,
overlap, incomplete horizon, invalid session and tampering. No new provider,
paid access, canonical data change or registry status promotion. No
production integration. Before actual backtesting, audit real rights-cleared
historical listing/price/action/FX coverage, actual fill assumptions,
delistings, costs, borrow availability, temporal strategy review and
survivorship. Review #152 and #114 dependency acceptance before wiring.
