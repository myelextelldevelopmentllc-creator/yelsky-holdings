# Local factory assignment queue (Stage 0 pilot)

Issue #132 remains the shared cross-chat coordination authority. This is an optional local queue for multiple processes on one Mac, not a replacement ledger or a deployed agent system. Claim recorded in #132 comment 7280321186. No new permanent feature ID; process scope and existing CORE-009/010/012 evidence boundaries. Main audited at b74dcc37766e3d66538d9a310126b0d157bc4349; existing parallel CI pilot #146 merged. No workflow, registry, provider, product, branch protection or billing changes.

## Legacy-compatible local use (after owner review and merge)

Use one private local database outside Git worktrees, e.g. `$HOME/.yelsky-factory/queue.sqlite3`. Do not share it over a network filesystem, commit it, or give its path to untrusted processes. Use a private directory and restrictive permissions. From the repository root:

```sh
umask 077
python3 -m research.factory_assignment_queue --db "$HOME/.yelsky-factory/queue.sqlite3" status
```

The Chief Architect first posts a real claim in issue #132 after checking current main, remote branches, open PR paths and registry. Create an assignment JSON outside the repository with keys id, role, priority (0 highest), branch, feature_ids (existing registered IDs; empty only for process-only work), paths (exact intended repository files, not globs), dependencies (existing local task IDs), ledger_comment (actual numeric comment ID). Example shape only; replace all sample values with approved, current assignments:

```json
{"id":"example-global","role":"global","priority":10,"branch":"global/example-global","feature_ids":["YEL-CORE-009"],"paths":["research/example_global.py"],"dependencies":[],"ledger_comment":123}
```

```sh
python3 -m research.factory_assignment_queue --db "$HOME/.yelsky-factory/queue.sqlite3" enqueue /path/to/approved-assignment.json
python3 -m research.factory_assignment_queue --db "$HOME/.yelsky-factory/queue.sqlite3" claim global worker-1
```

A claim returns a local token or null if no eligible assignment. Retain the token locally; it is not GitHub authentication. Use `handoff TASK TOKEN --pr NUMBER --base SHA --head SHA` only after posting PR evidence to issue #132. Handoff retains locks while review is pending. Chief may `hold TASK --ledger-comment NUMBER`; only explicit `requeue` releases a held assignment for renewed work, after confirming old workers and branches no longer conflict. Owner uses `record-merged TASK --pr NUMBER --ledger-comment NUMBER --merge-sha SHA` or `record-closed TASK --pr NUMBER --ledger-comment NUMBER` only after independently checking the actual GitHub disposition; this records a local declaration, not a GitHub action. Closed-unmerged dependencies do not unlock children. No automatic timeout reclaim. All commands require the same --db path.

Transactional SQLite BEGIN IMMEDIATE prevents double-claims among cooperating local processes. Writer reservations apply to declared paths (case-insensitive, ancestor collision detection) and feature IDs through review/hold; legacy dependencies and all release records still require recorded merges. The V2 offline phases below do not authorize release. No remote locking, authentication, actual GitHub verification, runtime enforcement of file boundaries, independent approval guarantee or automatic merging. Local state can drift if agents bypass the queue or enter incorrect evidence. Do not use local state as release authorization. A hold/requeue or owner disposition is a procedural action by a trusted local operator, not an authenticated permission. No agent spawning yet: next increment must verify locally installed CLI, authentication/plan limits, isolation, bounded concurrency and safe read/write permissions before executing any AI process. The original eight synthetic tests cover races, locks, dependencies and invalid state transitions and remain unchanged. No paid API calls.

## DAP-01 Assignment Queue V2 (offline extension)

Chief reservation 7398400467 authorizes only this existing module, test file and document. The queue is still advisory and local. Issue #132 remains authoritative; no new queue, service, remote writer, workflow, production release gate or feature ID is introduced.

### Upgrade and compatibility

Stop all old queue processes and make a verified private SQLite backup using SQLite's backup API (not a live database-file copy). Open the existing queue with the upgraded CLI. Within one `BEGIN IMMEDIATE` transaction V2 adds columns, an append-only event table, downgrade guards and `PRAGMA user_version=2`; legacy version 0/1 data, states, PRs, branch IDs, tokens, and merge references are preserved. Each existing assignment receives a `migration_observed` event at the actual upgrade UTC time, with no inferred historical transition time. Reopening is idempotent; unknown versions and incomplete schema fail closed. Failure rolls back all migration changes. The original manifest and CLI commands remain valid. Status includes new fields; consumers must tolerate additional JSON keys. Never run old writers against V2: a connection-local SQLite function and triggers reject V1 writes, not a security boundary against an operator able to alter the database or register functions. No in-place downgrade; restore a verified backup only under Chief/owner recovery procedure. Do not restore over a live queue. Back up the database and its event history together.

### Lanes, dependency phases and exclusive ownership

Legacy `dependencies` remains a list of already enqueued task IDs. Omission of V2 fields retains the `write` lane and **merged-only** dependency behavior. Optional `lane` is `write`, `fixture` or `review`; optional `phase_dependencies` is a list of exact pin objects for IDs in `dependencies`:

- `{"id":"parent","phase":"offline-ready","tree_sha":"<40 lowercase hex>","manifest_sha256":"<64 lowercase hex>"}` requires a current detached handoff with matching retained canonical manifest and still-satisfied dependency pins.
- `{"id":"parent","phase":"accepted","tree_sha":"<40 lowercase hex>","manifest_sha256":"<64 lowercase hex>"}` additionally requires recorded independent acceptance of that exact manifest.
- `{"id":"parent","phase":"merged","merge_sha":"<40 lowercase hex>"}` requires the recorded matching actual merge SHA. Unspecified dependency IDs retain V1 merged-only semantics.

A held, closed, absent, stale or wrong-pin prerequisite does not unlock offline work. Recheck pins when claiming, handing off, accepting and attaching/releasing; transitive offline evidence is held if an upstream pin becomes invalid. No implicit release from acceptance. `fixture` and `review` are read-only lanes, require nonempty explicitly pinned dependencies, can inspect overlapping paths/features, and cannot attach PRs or record a merge. Their unchanged checkout HEAD must match an exact pinned dependency (for offline pins, HEAD and tree; for a merge pin, merge SHA), and overlapping known file postimages must match. Other declared files and additional dependency inputs still require independent checkout verification. A lane is immutable through the public API; requeue never changes it. A read-only lane can produce synthetic fixtures/logs outside the checkout, not modify reserved product files.

`worker_active` is a lease while state is `claimed`, case-insensitive by worker label. Handoff or explicit hold invalidates the token and releases that execution lease, not the writer reservation. A `write` assignment retains case-insensitive exact/ancestor path and feature locks through claimed/review/held, including accepted detached candidates. Disjoint work may then use the same worker; overlapping work remains blocked. No automatic expiration, reclaim, timeout, remote lock or enforcement of worker filesystem access. Operator must ensure a stopped worker and any conflicting worktrees are safe before explicit hold/requeue/closure; a malicious or noncooperating process can ignore a procedural lock.

### Offline handoff and review

Supply an actual sanitized manifest JSON, not the placeholders below. The exact keys are `assignment_id`, `lane`, `base_sha`, `head_sha`, `tree_sha`, `files`, `dependencies`. `files` is a nonempty list of at most 100 exact reserved paths, each with `path`, `blob_sha` (full lowercase Git SHA-1), and `mode` (`100644` or `100755`). A writer uses distinct base/head and reports changed regular-file postimages; a read-only lane uses identical base/head and reports inspected files. Deletions, symlink and submodule evidence are not supported by this offline V2 contract; hold for Chief review rather than invent a blob. `dependencies` lists every satisfied exact pin; legacy merged-only dependencies must supply their actual merge SHA here. The queue does not itself inspect Git trees, discover changed paths or authenticate artifact bytes. Actual completeness and exact file/tree/commit identities must be verified externally before recording.

Digest the canonical manifest with Python `json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode("utf-8")` after sorting `files` by `path` and `dependencies` by `id`; SHA-256 of these bytes is the manifest digest (not the raw file's pretty-printed JSON digest). Duplicate JSON keys, duplicate/case-ambiguous file paths, invalid types, mismatched lane, missing pins, unsupported modes, altered digest or stale claim are denied. Canonical manifest bytes and the digest are retained in the row and the append-only journal. Rehashing a modified row cannot replace the retained handoff event. Handoff reference must be different from the assignment claim reference. Example CLI (actual values are owner-supplied):

```sh
python3 -m research.factory_assignment_queue --db "$DB" offline-handoff TASK TOKEN manifest.json --manifest-sha256 DIGEST --ledger-comment HANDOFF_REF
python3 -m research.factory_assignment_queue --db "$DB" accept-offline TASK --tree TREE --manifest-sha256 DIGEST --reviews reviews.json --actor chief --ledger-comment ACCEPTANCE_REF
```

`reviews.json` is a nonempty array of objects with exactly `role`, `reviewer`, `ledger_comment`. Roles: `qa`, `financial-auditor`, `data-auditor`, `security-auditor`. Use actual independent PASS receipts on the exact candidate; roles, actor labels and references must be distinct, the author cannot be the reviewer or acceptance actor, and neither original claim nor handoff nor acceptance comment may be reused as a review reference. Case variants of actor labels are not distinct. The queue records declarations and binds them to the frozen manifest; Chief still determines all required review scopes and verifies identities, receipts, actual results, rights and environment. One local `accepted` phase does not certify external review completeness, full repository tests, production rights or an owner decision. P2 authenticated collection/evidence contract is outside this increment.

A writer may record an actual associated PR only after independent offline acceptance **and all dependencies are actually merged**; this does not create the PR. The base/head/tree/manifest must match accepted evidence. No promotion of read-only lanes. Example:

```sh
python3 -m research.factory_assignment_queue --db "$DB" attach-pr TASK --pr PR --base BASE --head HEAD --tree TREE --manifest-sha256 DIGEST --actor chief --ledger-comment PR_REF
python3 -m research.factory_assignment_queue --db "$DB" record-merged TASK --pr PR --merge-sha MERGE --actor owner --ledger-comment MERGE_REF
```

The latter is only a record of an independently confirmed real GitHub disposition, not a merge or release command. Held offline candidates cannot record a merge. Legacy PR handoff still requires all dependencies merged. `close-offline TASK --tree TREE --manifest-sha256 DIGEST --actor chief --ledger-comment REF` explicitly abandons an unattached offline candidate (no merged dependency is satisfied); normal `record-closed` handles associated PRs. `hold TASK --blocker-code evidence --actor chief --ledger-comment REF` retains writer reservations; blocker codes are `unspecified`, `dependency`, `evidence`, `review`, `conflict`, `rights`, `security`, `environment`, `owner`, `test-failure`. `requeue` clears the active candidate and acceptance fields, invalidates previous tokens and preserves their journal history; Chief must independently verify safe recovery. No auto-retry or auto-reclaim. All production release, rights, exact current-base CI and owner approval gates remain external and unchanged.

### State events and evidence limitations

`events [--task TASK]` emits ordered JSON records with sequence, actual UTC time, kind, from/to state, actor, ledger comment, and structured details. State mutation and event insertion are atomic. Acceptance is a review-to-review event, not a new merged state. `status` includes phase, evidence status, worker activity and writer reservation; stale/tampered retained evidence is not accepted. Claim tokens are excluded from status/events; only the successful claim response contains the token. UTC wall-clock timestamps are actual local observations, not monotonic elapsed-time proof; sequence is insertion order. Existing legacy calls that omit an optional actor or reference use their original procedural default/reference (not new authenticated actions). SQLite update/delete triggers protect event rows against ordinary edits, and V2 guards prevent old-client writes; an operator controlling the database, its schema or process can defeat these safeguards. No authenticated remote actor or cryptographic append-only ledger is claimed. Do not treat user-provided labels, SHA strings or comment numbers as proof of GitHub facts, authority, test execution or release authorization.

Run the full packaged local queue suite with `python3 -m unittest discover -s tests -p test_factory_assignment_queue.py -v`. It includes the unchanged eight V1 tests and new migration/rollback, concurrent process/worker, phased dependency, read-only lane, evidence lineage, stale token, closure, journal and CLI tests. Use a private temporary database and synthetic values only. No network, agent launch, GitHub Actions or paid API is needed for this suite. Independent QA/Security and exact full-checkout integration remain required before adoption.
