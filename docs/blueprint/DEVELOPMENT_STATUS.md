# Development checkpoint — 27 November 2026 ET

Audited main `dd50453adecdd541422050f874fd36745dc1344c` against
`IMPLEMENTATION_PLAN_V03.md` and `MIGRATION_PLAN.md`.

## Current stage

YELSKY is an existing US equity research workbench being expanded into the global
blueprint. The immediate implementation stage is **PR D: provider controls**.
PR A preservation fixtures, PR B optional terminal shell and PR C additive
identity pilot exist on main. Their existence does not complete the wider phases.

| Blueprint phase | Evidence and remaining scope |
| --- | --- |
| 0: audit and source governance | Blueprint and approvals recorded; 528 feature/coverage rows and 223 source/access rows reconcile. Endpoint rights and release verification remain incomplete. |
| 1: identity, ingestion and provenance | SEC ingestion and additive issuer/listing identity pilot implemented; global instrument resolution, historical validity and cross-listings remain incomplete. |
| 2: analytics, screening and graph foundation | Screens, valuation and financial tools exist; evidence-backed relationship graph remains pending. |
| 3: global macro and international sources | FRED integration and many bounded provider audits exist; audited credentials are not production connectors. |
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

## This PR D increment

- `python3 -m research.registry_validation` checks CSV structure, nonempty tables,
  permanent ID uniqueness/format, matching feature names and identity sets,
  source/access equality, and candidate-source references. Invalid input exits 1.
- `research.provider_control` provides a default-disabled exact-GET endpoint,
  purpose, dated rights evidence and verified-free-access gate plus durable daily
  request reservations. SQLite serializes concurrent reservations. Failed requests
  retain their reservation; caller transactions cannot be accidentally committed.
- No enabled provider policies are supplied. This is an offline foundation, not a
  network client. Legacy connectors are unchanged and do not yet use these controls.
- Existing feature IDs YEL-CORE-009, YEL-CORE-010, YEL-CORE-017 and YEL-CORE-018
  cover this work. None of these full requirements is declared complete. No IDs,
  source rows, credentials, subscriptions or framework migrations are added.

## Validation

Baseline: 114 Python tests passed. With this increment: 122 Python tests passed;
all 13 existing JavaScript test files passed. Registry check: 528 features,
528 coverage rows, 223 sources, 223 access rows, zero errors.
Synthetic regressions cover endpoint/purpose/method denial, expired reviews,
missing rights, UTC dates, quota exhaustion, persistent failure accounting,
concurrent connections, caller transaction preservation and corrupt registries.

Local browser suite could not launch because `/usr/bin/chromium` points to a
missing executable. No browser parity or deployed-device result is claimed.
The existing full Python/JS/browser CI remains the review gate and now also runs
registry validation when blueprint CSVs change. No production deployment, secret
read, provider request or paid access occurred.

## Next implementation increments

1. Add a bounded transport using these reservations before every attempt, with
   disabled redirects, reviewed query parameters, byte/time limits, retry/backoff,
   safe diagnostics and cache behavior. Bind trusted endpoint policies to source
   registry records and preserve endpoint review versions.
2. Select one permitted keyless pilot from the PR D plan (NY Fed/OFR/World Bank/
   GLEIF), review its exact endpoint and terms, and add normalization fixtures,
   timestamps, units, revision, freshness and internal coverage status.
3. Connect the status to API Control Center and test failure isolation from the
   existing refresh. Migrate existing providers individually after regression checks.
4. Then implement evidence-backed graph edges and a sourced supplier/customer pilot.

Budget limitations: limits apply per stable policy ID per UTC day in one local
SQLite database. They do not meter other machines, manual account use, monthly
credits or byte quotas. Do not activate an endpoint until its full account and
transport limits are enforced. No public redistribution follows from a passing
sample or from a policy reservation.
