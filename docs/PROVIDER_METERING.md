# Shared provider limits · development review

YEL-CORE-018 and YEL-CORE-005 · 26 December 2026

The OpenFIGI mapping policy remains disabled. No binding, contract, permission,
credential, entitlement decision or live quota is created by this code.
The existing private Worker access check still controls the mapping route.
A public listing is not evidence of a right to submit its identifier.

## Reservation

The trusted service policy must supply a reviewed, stable account alias,
review instant, daily request ceiling, rolling minute ceiling, daily payload
byte ceiling, zero cost ceiling and zero cached payload allowance. The alias
is a non-sensitive identifier shared by every operation using the same
provider account. It must never be a credential, a digest of a credential,
or a name chosen by the requesting browser. Each operation still requires
its own approval, rights record, expiry, reviewed inputs, request and
response limits, purpose and method. The mapping route refuses an absent
account policy. Existing endpoint-only test callers of migration 0003
retain their original, narrower contract.

One D1 batch prunes older days for the account and conditionally inserts a
reservation. Each admitted request spends the full allowed request and
decoded response body size in advance, even on failure. HTTP overhead,
Cloudflare billing metrics and storage used by D1 itself are outside this
payload budget. Zero provider payload bytes may be cached. Reservations
contain the operation and account aliases, byte and request ceilings,
UTC timestamps, method and POST digest. Never copy this private ledger
into an artifact, including diagnostics. Admission stops on clock regression,
active hold, same-day policy ceiling drift, quota exhaustion or database failure.
The old day remains in the window for a minute across UTC midnight.
A response with zero requests remaining, HTTP 429 or HTTP 503 with Retry-After
holds the account. Both Retry-After and RateLimit-Reset are honored when
present. Later responses cannot shorten that deadline. No automatic retry.

The mapping route sets a pending flag in the same statement as the initial
reservation. It blocks another operation on that account until the response
headers and any hold have been recorded. A failed hold write or a terminated
Worker leaves the pending row in place, even after midnight and pruning.
The operator must keep the pilot disabled, reconcile the actual provider
reset window and in-flight attempts, then review the affected reservation
before any manual recovery. No automatic reset is safe on missing headers.

The account alias and policy set must be reconciled with all consumers
before activation. A separate workflow, another deployment or a local
SQLite database cannot share D1 limits without a reviewed connection to
that same service. In particular, the transport and official-series paths
have different quota owners. The account test does not certify them.

## Review and reversal

1. Confirm all callers, provider documentation, identifier input rights,
   response field display, storage and export rights, retention, free capacity,
   external usage and provider-specific limits. Keep unrelated or overlapping
   consumers disabled unless they share the reservation path.
2. Independently review the additive migration 0004 on a private D1 staging
   database, with separate authorization. Check that the Worker can write
   both tables. Run the concurrency, failed batch, hold and UTC rollover
   tests before reviewing activation. No hosted migration was performed.
3. Roll back by disabling the pilot and restoring the previous reviewed
   Worker. Preserve the ledger and holds until the metering windows and
   applicable retention requirements have passed. Do not reset a running
   budget by switching aliases or dropping tables. The disposable SQLite
   test checks removal and reapplication without touching migration 0003.

[OpenFIGI mapping and rate limits](https://www.openfigi.com/api/documentation)
describe the 60-second window, the API key or address scope, rate headers
and V3 warning for a missing match. The local rolling window is conservative.
[Cloudflare D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)
describe transaction rollback. The offline check uses actual SQLite transactions
with separate connections and injected HTTP responses. Provider reachability,
D1 runtime parity, free headroom and field rights remain unverified.
