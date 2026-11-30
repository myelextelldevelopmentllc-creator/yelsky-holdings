# Open DART corporate snapshot and financial context preparation

Existing YEL-CORE-002/005/007/008/009/010/012 and YEL-TERMINAL-014/029 scope. Initial main 96165981bba2a876e3e37c8872cb9a0ae705553f. Nine active PRs inspected; #139 CI passed but is separate, UK branch exists and Brain ingestion security is owned elsewhere. No general archive handling or canonical changes.

Official corporation-code guide https://engopendart.fss.or.kr/guide/detail.do?apiGrpCd=DE001&apiId=AE00004 specifies 8-digit corporation and 6-digit stock codes and a corporate-overview modification date. The latter is not listing-effective date. Strict offline synthetic XML only, already unpacked, size and row bounded, DTD/entity rejected, duplicate corp codes rejected, ambiguous stock associations unresolved. Names discarded. No historical alias intervals inferred; unlisted blank is not a verified delisting. Actual XML schema exceptions and ZIP integration are unverified.

Official major-accounts guide https://engopendart.fss.or.kr/guide/detail.do?apiGrpCd=DE003&apiId=AE00034 supplies receipt, stock code, report, fiscal year, CFS/OFS, BS/IS, period text, currency and current/cumulative amounts. The full-statements guide AE00036 separately explains quarterly income amounts. The major-accounts fixture requires an explicit fresh master association; this is not proof of receipt-time identity, because the endpoint does not echo corp_code. Preserve both amount roles, source labels and period text, no canonical concept, date parsing, currency conversion, quarter derivation, correction inference or cross-row arithmetic. A blank or dash is missing in this proposed fixture profile, never zero; actual provider sentinel conventions, scale, fiscal periods and historical identity require verification. Receipt prefix date is a conservative fixture check, not original publication time. No point-in-time historical use of the financial snapshots. The proposed 24-hour master age is not provider policy. Seven tests. Production remains disabled; document rights and free budgets, explicit receipt amendment evidence, actual source response validation, shared archive safeguards and Stage 1/2 gates required. No paid service, API request, registry changes or automatic merge.

## Follow-up: explicit request scope and provisional identity (2026-11-30)

Issue #132 claim 7281267001; this corrects the merged #144 fixture, not the open
#139 disclosure-list or #148 revision-history contracts. The major-accounts
request is corporation-code scoped: callers must now explicitly pass paired
`stocks` and `corporations` tuples. This intentionally tightens the synthetic
pilot signature; repository search found only its unit-test callers. Require
unique codes, matching current master candidates, and at least one returned
row per requested pair. Incomplete responses fail closed; this does not certify
financial statement completeness. Contradictory optional response corporation
codes and receipt IDs shared across stock codes are rejected. An echoed code
matching the request does not establish receipt-time filer identity.

`Account.snapshot_corporation` records only the provisional association;
`Account.corporation` now returns None because verified filer identity is
unavailable. The source row key uses stock and receipt, not inferred issuer
identity. Keep master retrieval/hash, request scope, response hash and parsed
receipt prefix date separately. The prefix is not a public release timestamp,
fiscal date or evidence of prior local availability. Do not map to canonical
identity or use these observations for historical financial reconstruction.
All existing rights and Stage 1/2 gates remain in place; no provider access,
production activation, or paid APIs. Seven additional targeted test methods
cover missing/mismatched request codes, partial results, conflicting receipt
and optional response codes, provenance, and absence of verified identity.
Independent QA/provenance review and full current-base CI required before merge.
