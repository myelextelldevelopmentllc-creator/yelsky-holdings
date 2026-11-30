# Stage 4 Brain security checkpoint

Base 72266841500b44c19960b5ea6d9824ba6a73f279; YEL-BRAIN-021 and YEL-BRAIN-024. Additive preparation, not production. No new feature IDs, external calls, paid inference, provider changes or deployments.

| Surface | Static finding / threat | Control and release gate |
|---|---|---|
| Hostile documents | Source instructions may attempt to override policy | Inert retrieval data, one explicit allowed tool, bounded request; test actual orchestration before activation |
| External inference | Existing ai-research.mjs and market-questions.mjs forward supplied passages to a metered API when configured | No external calls here; owner verify default-deny egress and rights/cost policy before live use |
| Citations | IDs alone do not establish semantic support; equity route accepts client snapshot | Preserve version, passage and review metadata; require claim-level independent review, server-authoritative data and abstention |
| Browser | IndexedDB is origin-wide; expiry checked on import/restore, offline revocation cannot propagate | Correct date validator if present; require per-use eligibility, device isolation, revocation/purge and concurrency tests |
| Local corpus | Review metadata is a human assertion, not proof of rights | Owner-only index, current versions, review expiry and revocation; owner doctor and lawful sample still required |
| Legacy archive | Aggregate ZIP/parser resource bounds and filesystem trust need review | Isolated parsers, compressed input budgets, hash reconciliation and quarantine |
| Credentials | Prompt, logs, exports or browser could leak secrets | Local dispatcher accepts no credential or endpoint; redacted receipt; separate history and configuration audit |
| D1 | Existing Access JWT and owner-scoped SQL are not proof of multi-user isolation | Two-principal negative tests, retention/deletion, no public cache and isolated recovery |
| Backups | Restored snapshot can revive revoked content | Encrypted backup, isolated restore, current revocation reconciliation before retrieval |
| OCI | Region, identity, resources and zero-spend guarantees unverified | Local readiness, authenticated private transport, budget controls, rollback and separate owner approval |

## Read-only boundary

Trusted application code supplies the root, not user or model input. searchBrain is the only operation; query, feature_id and limit only. Read-only SQLite, cooperative two-second SQL progress deadline, bounded response, redacted evidence digest and elapsed time. The receipt is returned, not persisted; no-match and unavailable are distinct. Not a hard process deadline, HTTP service, model sandbox, durable audit sink or multi-user ACL. Existing OpenAPI status route remains unimplemented. Do not connect the dispatcher to model-selected tool calls.

## Operations

Freshness is independent from last request outcome; adapters must supply the provider-specific cadence and provenance after coordination. No adapter or scheduler is activated. Never label absent success as fresh.

Backup: use SQLite online backup, not a bare copy of a live WAL database; encrypt at rest, isolate destination and keys, verify checksum and integrity, compare reviewed search and document/version counts, replay revocations and expiry before serving. Never overwrite production. RPO is time between last verified recoverable snapshot and incident; RTO is time from declared recovery start to verified readiness. Owner approves retention, encryption and targets. No actual restore verified.

Benchmark: target 50 human-reviewed questions covering answerability, stale and revoked data, adversarial text and isolation. Score correctness, semantic citation support, abstention, leakage, latency and resource use. No model quality measured here. Pin specific Qwen/Llama checkpoint and model license; pin FAISS/MLflow software and dependency licenses; no telemetry or artifact egress. No model integration or license clearance.

Run full interface CI and synthetic tests. Do not promote feature status. No owner corpus, OCI, D1 contents or credentials accessed. No deployment or merge.

## Follow-up acceptance fixtures

The PR includes real-index synthetic doctor/review/revocation coverage, an isolated SQLite online backup/restore and revocation-replay test, and a seed of 50 synthetic benchmark questions (25 answerable, 25 deliberately unsupported future periods). No model execution or owner encrypted backup has been verified. The benchmark is not a human-reviewed production quality suite; hostile text and authorization tests are separate. The branch incorporates newer unrelated main work after overlap review.
