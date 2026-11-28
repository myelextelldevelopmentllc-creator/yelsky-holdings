# Development checkpoint — 28 November 2026 ET

Audited main `dd532a368f36a20c9bbf66a2bacd5449554cb36c` against
`IMPLEMENTATION_PLAN_V03.md` and `MIGRATION_PLAN.md`.

## Current stage

YELSKY is an existing US equity research workbench being expanded into the global
blueprint. PR D now has the registry validator, bounded transport, private status
integration, and one implemented keyless indicator pilot in this increment.
PR A preservation fixtures, PR B optional terminal shell and PR C additive
identity pilot exist on main. Their existence does not complete the wider phases.

| Blueprint phase | Evidence and remaining scope |
| --- | --- |
| 0: audit and source governance | Blueprint and approvals recorded; 528 feature/coverage rows and 224 source/access rows reconcile. Endpoint rights and release verification remain incomplete. |
| 1: identity, ingestion and provenance | SEC ingestion and additive issuer/listing identity pilot implemented; global instrument resolution, historical validity and cross-listings remain incomplete. |
| 2: analytics, screening and graph foundation | Screens, valuation and additive relationship graph foundation exist; supplier edges remain pending verified issuer identity. |
| 3: global macro and international sources | FRED integration and a bounded NY Fed GSCPI vintage pilot exist; other audited credentials are not production connectors. |
| 4: exposure/equity graphs and terminal | Optional Terminal 2.0 shell exists; linked exposure/equity graph engines remain pending. |
| 5: Brain orchestration | Existing retrieval, deterministic research and optional hosted AI routes; Qwen/Llama, FAISS and MLflow remain candidates, not installed runtime capabilities. |
| 6: Atlas | Approved source/capability planning; no validated integrated Atlas runtime established by this audit. |
| 7: portfolio, backtests and Lab | Manual paper tools and selected calculations exist; point-in-time universe, delistings and adjusted-return gates remain. |

PR #63 is merged. Later Batch 6/7 reconciliation is already on audited main:
33 approved proposals, eight new IDs and 25 extensions. Do not redo those batches.
Open PR #65 addresses acquisition probe exit statuses; this increment does not
modify or supersede its scripts. Tiingo and FEC have follow-up passing sample
checks recorded in `FINAL_ACQUISITION_APPROVED.md`; CoinGecko and USDA diagnostics
remain unresolved. No new provider checks were performed here.

## Current PR D state

- `python3 -m research.registry_validation` checks CSV structure, nonempty tables,
  permanent ID uniqueness/format, matching feature names and identity sets,
  source/access equality, and candidate-source references. Invalid input exits 1.
- `research.provider_control` provides a default-disabled exact-GET endpoint,
  purpose, dated rights evidence and verified-free-access gate plus durable daily
  request reservations. SQLite serializes concurrent reservations. Failed requests
  retain their reservation; caller transactions cannot be accidentally committed.
- NY Fed GSCPI is the first enabled keyless pilot. Its exact CSV endpoint uses
  one durable request reservation per UTC day, disables redirects, caps transfer
  size and timeout, and retains each release vintage in a private SQLite cache.
  Data & Coverage exposes only the latest reading, vintage, cache count and
  attribution. A failed request leaves the previous cache intact and does not
  block the SEC refresh. Other legacy connectors remain outside these controls.
- Existing feature IDs YEL-CORE-009, YEL-CORE-010, YEL-CORE-017 and YEL-CORE-018
  cover this work. None of these full requirements is declared complete. No IDs,
  credential references, subscriptions or framework migrations are added.

## Validation

The current local suite passes 139 Python tests. Registry check: 528 features,
528 coverage rows, 224 sources, 224 access rows, zero errors. Focused provider
tests cover vintage preservation, malformed data, private cache round-trip,
daily request exhaustion, transport failure accounting and refresh isolation.
Synthetic regressions cover endpoint/purpose/method denial, expired reviews,
missing rights, UTC dates, quota exhaustion, persistent failure accounting,
concurrent connections, caller transaction preservation and corrupt registries.

Local browser suite could not launch because `/usr/bin/chromium` points to a
missing executable. No browser parity or deployed-device result is claimed.
The existing full Python/JS/browser CI remains the review gate and now also runs
registry validation when blueprint CSVs change. No production deployment, secret
read, provider request or paid access occurred.

## Next implementation increments

1. Await the PR checks and merge the GSCPI pilot increment; confirm the production
   build reports the pilot status and that the monthly source vintage advances.
2. Bind provider policies to registry records and add independent transport,
   cache and quota tests for each source before enabling further pilots.
3. Review the next dataset (OFR, World Bank or GLEIF) at its exact endpoint,
   including source-specific terms, release vintage, retention and display rights.
4. Resume the evidence-backed graph supplier/customer pilot once canonical
   counterparty issuer identities are supported by filing evidence.

Budget limitations: limits apply per stable policy ID per UTC day in one local
SQLite database. They do not meter other machines, manual account use, monthly
credits or byte quotas. Do not activate an endpoint until its full account and
transport limits are enforced. No public redistribution follows from a passing
sample or from a policy reservation.
