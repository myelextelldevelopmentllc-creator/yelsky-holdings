# OCI Brain deployment stages

**Status: design groundwork. No OCI resource is verified or deployed.**  
This document sequences a possible private Brain/KAE deployment while preserving the existing Yelsky application. It records no tenancy IDs, addresses, secrets, or resource claims.

## Current baseline

- The application already uses Cloudflare Workers and D1 for existing app/edge functions.
- The private Knowledge Library is owner-operated, local, and based on SQLite/FTS5.
- The browser Brain can receive a reviewed private snapshot manually; this is not a live service connection.
- The repository contains no OCI runtime, Brain HTTP API, network deployment, or verified Oracle environment.
- A VCN and subnet layout discussed in chat is a proposal only. Confirm actual OCI inventory in the owner account before treating any resource as present.

## Target boundary

Cloudflare remains the current application and edge layer. OCI is a candidate private compute location for a narrow Brain/KAE service. The KAE corpus and index remain owner-local until an explicit copy/synchronization design is reviewed. If a cloud copy is later justified, it is derived, private, encrypted, access-controlled, and capable of honoring source review expiry and revocation.

The Brain service should begin with read-only search/status operations and citation-preserving results. The deployment must not expose SQLite, corpus files, administrative endpoints, or model credentials on public routes. Cloudflare-to-OCI connectivity is intentionally undecided: evaluate an outbound private tunnel and an authenticated gateway before implementation. Do not assume a private OCI address is directly reachable by a Cloudflare Worker.

## Stage 1 local smoke-test reference\n\nUse [Local KAE readiness and smoke-test record](LOCAL_KAE_READINESS.md) to verify the owner-operated library, rights/review behavior, private export, and backup restore before any OCI corpus copy.\n\n## Service API contract\n\nThe proposed read-only contract is recorded in [brain-readonly-v1.openapi.yaml](api/brain-readonly-v1.openapi.yaml). It describes the future status and lexical search operations only; it does not implement a server, select the network path, or authorize a deployment.\n\n## Stages and exit criteria

### Stage 0 — architecture groundwork (this increment)

- Document the Cloudflare/OCI boundary and local-library source-of-truth rule.
- Record the decision not to provision or expose OCI resources in this increment.
- Define the follow-up decisions and release gates below.

**Exit:** ADR-002 and this runbook are reviewed and merged.

### Stage 1 — owner environment and cost readiness

- Inspect the owner-controlled OCI tenancy and current resource inventory.
- Choose a region based on actual availability, latency, data residency, and price.
- Set a monthly spend ceiling and confirm the selected shape/storage/network fit it. Treat “Always Free” eligibility as something to verify in the account and region, not as a blanket cost guarantee.
- Decide identity, MFA, break-glass access, secret handling, log retention, egress policy, backup encryption, and recovery objectives.
- Verify the local-library smoke test, corpus inventory, provenance, rights, and revocation workflow.

**Exit:** written owner-approved deployment parameters and a no-surprise cost estimate; no unresolved data-rights blockers.

### Stage 2 — isolated OCI foundation

- Design compartments and least-privilege policies before creating resources.
- Use private compute subnets; deny inbound internet access to the VM and database. Permit only required egress and managed service endpoints.
- Avoid public IPs on compute. Use an approved administrative access path; do not open SSH globally.
- Use encrypted persistent block storage for a single-node local SQLite index if the pilot requires it. Do not use a shared/network filesystem for SQLite.
- Configure encrypted, versioned backups and test restore before loading any corpus.
- Keep credentials in an appropriate secret manager and out of Git, images, logs, and user-facing configuration.

**Exit:** isolated environment, verified backup restore, auditable access, metered spend, and a recorded rollback procedure.

### Stage 3 — narrow private service pilot

- Package a read-only Brain/KAE API with authentication, request-size limits, timeouts, rate limits, structured redacted logs, and health/readiness checks.
- Establish Cloudflare-to-OCI transport only after the follow-up network decision. Validate denial from unauthorized identities and from the public internet.
- Use a tiny, explicitly rights-reviewed sample dataset. Preserve citation, source, version, review-expiry, and revocation metadata end to end.
- Test expired/revoked-source exclusion, prompt-injection handling, missing-data refusal, service outage behavior, and cost controls.
- Keep the existing local/browser workflow available as a rollback path. Do not enable autonomous ingestion, broad corpus sync, or unreviewed AI actions.

**Exit:** security and retrieval tests pass, citations resolve, rollback is rehearsed, and an owner explicitly accepts operational cost and data handling.

### Stage 4 — controlled expansion

Only after the pilot is stable, consider scheduled refresh, larger private corpus sync, semantic retrieval, or additional Brain tools. Each requires its own rights, quota, observability, retention, backup, and quality gate. Benchmark SQLite/FTS5 before introducing embeddings or a different database.

## Decisions still required before implementation

- OCI account/tenancy and selected region/resource inventory
- Monthly cost ceiling and allowed resource classes
- Private API transport and identity model
- Whether any corpus copy is needed, what fields may be copied, and how revocations propagate
- Secret management, log policy, backup/restore objectives, and incident response
- API contract, deployment packaging, and operational ownership

## Rollback

Stop the OCI service and route users back to the existing browser/local workflow. Preserve the local KAE library as the source of truth. Revoke copied credentials, isolate the OCI copy, and follow documented retention/deletion requirements for data and backups. Do not delete source materials or backups until rights and retention obligations are confirmed.
