# Incremental migration and roadmap
0. Review blueprint, reconcile backlog, establish reproducible baseline tests and deployed snapshot; no production changes in this PR.
1. Add universal entity IDs alongside existing CIK and ticker records. Inventory schema, record reversible migrations, preserve current source hashes and listing snapshots. Acceptance: idempotent migration, no lost observations, duplicate ticker across exchanges resolved, rollback verified, baseline tests unchanged.
2. Introduce evidence-backed graph edges and deterministic internal tool API. Start with a small sourced US supplier/customer pilot, no fabricated relationships. Acceptance: direction and as-of queries, cited source, missing exposure null; permissions enforced. Keep existing screens/DCF regression fixtures.
3. Add international exchange discovery and economic indicators in jurisdiction batches. Store all discovered securities; eligibility separate. Normalize FX, IFRS/GAAP and publication vintages. Acceptance: source/license gate, independent checks of three issuers per pilot, coverage dashboard, failure recovery.
4. Build linked exposure and equity graphs, then dockable terminal workspaces. Preserve keyboard shortcuts, accessibility, existing model edits and exports. Acceptance: context propagation, chart/table consistency, historical filtering, unknown values visually distinct.
5. Extend Brain with typed read-only tools and auditable analysis; preserve private corpus and access isolation. Acceptance: golden tool fixtures, citation checks, prompt injection tests, missing data refusals, cost controls.
6. Atlas: start with aggregate PortWatch and public port data, then permitted commercial vessel/aircraft feeds; validate coverage, retention and cargo estimation uncertainty. No exact manifest assumptions.
7. Risk, deals, backtesting and Lab: require point-in-time data, delistings, adjusted returns, fees and independently checked calculations before claims.
Database migration proposal: first extend SQLite and use an adapter interface; benchmark PostgreSQL/PostGIS only after workloads justify it. Dual-read comparison, checksums and rollback before moving production. Keep D1 private storage separate; no destructive schema changes. 
Release gate: run Python/JS/browser tests, full SEC bulk refresh and deployed public/private checks from existing release backlog. Each phase requires a reviewed PR, feature IDs and explicit verification evidence.

## v0.2 sequencing overlay
P0: baseline parity inventory and regression fixtures before any terminal redesign, universal identity, entitlement scanner, quota and license controls. P2: pilot liquidity (OFR/NY Fed), industry input-output and entity registry analytics using dated public datasets; then industrial, hazard and research graphs. P3: digital assets only after explicit rights review and identity normalization. No destructive migration, paid API call, deployment or UI change in this documentation release. See [v0.2 acceptance criteria](V02_EXPANSION.md).

## v0.3 execution overlay
Follow [implementation plan](IMPLEMENTATION_PLAN_V03.md): parity baseline → optional Terminal shell → identity pilot and provider control → evidence graph → global analytics and Brain. Keyless pilots can proceed after baseline in parallel; no default redesign without parity tests. Existing migration constraints retained.


## OCI Brain/KAE sequencing overlay

The OCI work follows the local KAE pilot; it does not replace the current Cloudflare app or create an immediate cloud corpus copy. Stage 0 is documentation/architecture groundwork. Before provisioning, complete the owner-environment, cost, rights, and security gates in [OCI Brain deployment stages](OCI_BRAIN_DEPLOYMENT.md). Before connecting the app, decide the private API transport and identity model. Keep the local library authoritative until a separate synchronization/migration design is approved. No OCI resource, paid service, public API, or deployment is included in the current increment. See [ADR-002](decisions/ADR-002.md).
