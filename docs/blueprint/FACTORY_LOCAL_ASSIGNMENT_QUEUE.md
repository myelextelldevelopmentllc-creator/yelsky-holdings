# Local factory assignment queue (Stage 0 pilot)

Issue #132 remains the shared cross-chat coordination authority. This is an optional local queue for multiple processes on one Mac, not a replacement ledger or a deployed agent system. Claim recorded in #132 comment 7280321186. No new permanent feature ID; process scope and existing CORE-009/010/012 evidence boundaries. Main audited at b74dcc37766e3d66538d9a310126b0d157bc4349; existing parallel CI pilot #146 merged. No workflow, registry, provider, product, branch protection or billing changes.

## Local use (after owner review and merge)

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

Transactional SQLite BEGIN IMMEDIATE prevents double-claims among cooperating local processes. Locks apply to declared paths (case-insensitive, ancestor collision detection) and feature IDs through review/hold; dependencies unlock only on recorded merge. No remote locking, authentication, actual GitHub verification, runtime enforcement of file boundaries, independent approval guarantee or automatic merging. Local state can drift if agents bypass the queue or enter incorrect evidence. Do not use local state as release authorization. A hold/requeue or owner disposition is a procedural action by a trusted local operator, not an authenticated permission. No agent spawning yet: next increment must verify locally installed CLI, authentication/plan limits, isolation, bounded concurrency and safe read/write permissions before executing any AI process. Eight synthetic tests cover races, locks, dependencies and invalid state transitions. No paid API calls.
