# Local KAE readiness and smoke-test record

**Purpose:** establish that the owner-operated KAE library is usable before any OCI deployment or corpus copy. Run on the owner's machine and private library. Do not put private corpus files or output snapshots in the Git checkout.

## Before running

- Use a local encrypted disk and a directory outside the repository.
- Confirm the documents were obtained lawfully and the review manifest reflects the permitted local processing and review date.
- Keep original files and their hashes; check that extracted pages/tables match the originals.
- Ensure the local library and exports directory are owner-only. Keep encrypted backups separate from the live index.
- Do not paste document text, credentials, or a full private manifest into issues, chat, CI logs, or this record.

## Smoke-test sequence

Run from the repository root in the existing Python environment:

```sh
export YELSKY_LIBRARY="$HOME/YELSKY_KNOWLEDGE"
python -m research.knowledge_library --root "$YELSKY_LIBRARY" init --registry docs/blueprint/FEATURE_REGISTRY.csv --coverage docs/blueprint/FEATURE_SOURCE_COVERAGE.csv
python -m research.knowledge_library --root "$YELSKY_LIBRARY" status
python -m research.knowledge_library --root "$YELSKY_LIBRARY" doctor
```

Expected first-run behavior: private owner-only directories are created; the queue is created or preserved; status reports a usable FTS5 index. A new empty library reporting zero current and eligible documents is normal. It does not prove any source has been acquired or approved.

For an authorized, reviewed batch, ingest and search using the commands in the [Knowledge Acquisition Plan](KNOWLEDGE_ACQUISITION_PLAN.md). Confirm results include source URL, passage ID, version hash, feature IDs, and review date in the saved metadata; verify the actual citation against the original file. Confirm an expired review and a revoked document are excluded from results. If review is renewed, re-ingest only after review; do not edit the index database manually.

Create a bounded private Brain snapshot using the documented `export-brain` command. Confirm the export is written inside the private library's `exports` directory and that the existing browser import shows expected passage counts and citation links. Use a feature filter when needed. Do not send the snapshot to a cloud service during this readiness step.

## Pass criteria

- [ ] Library initialization and status complete without permission errors.
- [ ] SQLite/FTS5 index opens; empty-library state is clearly distinguishable from unavailable/corrupt state.
- [ ] A rights-reviewed source can be searched and cited back to its original page/section.
- [ ] Expired, revoked, and superseded content is excluded.
- [ ] Export remains owner-only, bounded, and outside Git; browser import preserves review-expiry behavior.
- [ ] Encrypted backup is made and a restore is verified before any cloud copy.
- [ ] No source text, secrets, or private path is exposed in a shared log or status output.

A failure blocks the OCI corpus-copy and service-pilot stages. Fix or document the failure locally; do not weaken privacy controls to get a passing result.

## Owner-side record template

Record counts and pass/fail results only. Do not include source text, filenames, reviewer names, credentials, tenancy identifiers, public IP addresses, or private URLs.

- Date and local timezone:
- Repository commit:
- Library initialized: pass / fail
- FTS5 status: pass / fail
- Rights-reviewed sample search: pass / fail / not run
- Citation checked against original: pass / fail / not run
- Expiry and revocation behavior: pass / fail / not run
- Snapshot export and browser import: pass / fail / not run
- Encrypted backup restore: pass / fail / not run
- Aggregate document/passage counts:
- Failure notes with sensitive details removed:
- OCI stage 1 remains blocked: yes / no

No account secrets or corpus content should be committed with this record.
