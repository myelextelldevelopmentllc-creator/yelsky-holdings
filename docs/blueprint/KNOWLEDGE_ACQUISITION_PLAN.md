# Knowledge Acquisition Engine — first private pilot

## Scope and preservation

Additive implementation for existing Brain, Core and analytical research requirements. Main checkpoint 19ab6a85095dd8ec45a5b6bb302438e622be2802; PR #75 remains independent. No permanent feature IDs added or promoted. Existing brain.py and build_private_brain.py remain unchanged; the fixed legacy builder is not replaced. The private KAE bridge reuses the browser's existing JSON import format and adds KAE review-expiry filtering on import and restore. SEC refresh, data registries and existing Brain workflows remain intact. KAE is a parallel local intake path.

## Local intake

Run from the repository, with paths outside the checkout:

```sh
python -m research.knowledge_candidates --registry docs/blueprint/FEATURE_REGISTRY.csv --coverage docs/blueprint/FEATURE_SOURCE_COVERAGE.csv --out /private/kae/feature-queue.jsonl
python -m research.knowledge_candidates --registry docs/blueprint/FEATURE_REGISTRY.csv --notion-csv /private/kae/notion-research.csv --out /private/kae/notion-candidates.jsonl
python -m research.knowledge_acquisition ingest --manifest /private/kae/reviewed.jsonl --root /private/kae/extracts --db /private/kae/index.sqlite --registry docs/blueprint/FEATURE_REGISTRY.csv
python -m research.knowledge_acquisition search --db /private/kae/index.sqlite --query "cost of capital" --feature YEL-DEALS-005
```

The Notion bridge reads an offline Research Library CSV with Name, Reference, Rights, Status and Features columns (linked feature titles must include their IDs). It produces candidates, never approval. This has not been exercised with a real Notion export; live API authorization, pagination, endpoint policy and revision sync remain separate gated work.

Each reviewed manifest line must contain exactly: document_id, path (relative .txt/.md path under private root), title, source_url (credential-free HTTPS reference without query or fragment), feature_ids (nonempty approved registry IDs), sha256 (of extracted bytes), reviewer, reviewed_on, review_until (ISO dates), rights_evidence, local_processing (true only after actual review), origin (local or notion-export), source_revision. Preserve original files and their hashes independently. The metadata is a human assertion, not cryptographic proof of a license or reviewer identity. Do not ingest restricted text, credentials, or sensitive personal information. Use a private filesystem directory with owner-only permissions and encrypted backups; never commit corpus, manifest or index.

Atomic bounded batches: <=1000 entries, <=5 MB per document, <=50 MB aggregate text, <=10 MB manifest. Repeated current versions are idempotent; identical bytes share passage storage; document provenance remains distinct. New versions are additive and old versions retained, not returned by search. Expired reviews are excluded from retrieval. Local literal search returns source URL, feature IDs, version, passage ID and optional page marker. No AI execution or network calls. This is a bounded pilot, not a high-throughput vector search benchmark. The revoke command blocks all versions of a document from search and re-ingestion, retaining the reviewer, date and reason. It is not a purge; if retention rights are withdrawn, isolate the database and review deletion/backup requirements before reuse. POSIX index files are created owner-only; existing permissive files are rejected.

To revoke a source from retrieval: `python -m research.knowledge_acquisition revoke --db /private/kae/index.sqlite --document-id DOCUMENT_ID --reviewer REVIEWER --reason 'Permission withdrawn'`.

## Acquisition priorities

First wave: the existing 89 Quant/Risk/Deals acquisition tasks in Notion. Examples of metadata-only candidate references (access does not establish processing rights):

- YEL-QUANT-016: Piotroski, Value Investing (2000), https://www.ivey.uwo.ca/media/3775523/value_investing_the_use_of_historical_financial_statement_information.pdf
- YEL-RISK-004: Rockafellar and Uryasev, Optimization of Conditional Value-at-Risk (2000), https://sites.math.washington.edu/~rtr/papers/rtr179-CVaR1.pdf
- YEL-DEALS-005: Damodaran, Cost of Equity and Capital (US), https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/wacc.html

No paper content is bundled. The feature queue covers all current permanent IDs, but its candidate source list is not exact endpoint or rights verification.

## Release gates and next increments

1. Run Python suite and registry validator; preserve all legacy functionality.
2. Audit the actual private corpus (not supplied to this PR); reconcile manifest and original/extracted hashes, source rights and duplicate revisions. Implement bounded PDF/table extractors, retention and purge controls before routine use.
3. Review actual Notion export; implement read-only Notion API policy, credential isolation, explicit free entitlement and pagination/quotas; test with fixtures and a separately approved small real sample.
4. Add provider-controlled research discovery (OpenAlex/Crossref and eligible open copies) only after endpoint rights and quota checks; no paid fallback.
5. Add full-text/semantic indexing with measured throughput, private isolation, cited deterministic Brain retrieval and prompt-injection tests. Benchmark before changing the legacy default.
6. For each analytical feature: original source and exact equation, variable/tag mapping, as-of conventions, independent fixture, code and CI. Keep status evidence-based. No public export, autonomous trading or deployment.

Rollback: stop using the new CLI and retain the existing Brain builder. New database is separate; no migration of existing research or UI state. Keep all 528 feature requirements and 224 sources. No new paid services.

## Increment 2 — local extraction and bibliographic normalization

Added research.knowledge_extract and research.knowledge_discovery on the same draft branch. Both remain offline; no acquisition by network, source policy change, or new provider entitlement.

```sh
python -m pip install '.[brain]'
python -m research.knowledge_extract --manifest /private/kae/originals.jsonl --root /private/kae/originals --output /private/kae/extraction-001 --registry docs/blueprint/FEATURE_REGISTRY.csv
python -m research.knowledge_discovery --provider openalex --input /private/kae/work-metadata.json --registry docs/blueprint/FEATURE_REGISTRY.csv --feature YEL-DEALS-005 --out /private/kae/candidates.jsonl
```

Original manifest uses the intake manifest fields except sha256 is replaced by original_sha256. All originals must be acquired separately, explicitly rights-reviewed and hash verified. Supported formats: UTF-8 text/Markdown, CSV, XLSX, PDF text via optional pypdf. Limits: 100 originals, 25 MB each, 50 MB aggregate original and extracted bytes; PDF 300 pages; spreadsheet 20,000 rows and 200,000 cells. Output is a new owner-only staged directory with reviewed.jsonl (processing permission, NOT methodology approval), per-original extraction audit and hashed text files. Run parsers in isolated, OS-resource-limited environments: size limits do not make malicious compressed files safe. PDF OCR/layout, equation/table fidelity, spreadsheet computed values, and source page validation require human/visual review. No automatic scientific or calculation approval.

Metadata adapters normalize supplied OpenAlex or Crossref JSON responses (max 100 items, 5 MB), reconcile feature IDs, deduplicate DOI within a response, and default every item to candidate and local_processing=false. No abstract, full text, or download URL ingestion. OpenAlex is in the source registry with prior bounded sample evidence; remaining rights and current account budget must be verified before live activation. Crossref is not a registered runtime provider; offline parsing does not register or enable it. Notion live API, cross-batch metadata identity merge, private corpus migration and extraction sandbox remain future gates. The existing 528 feature IDs and 224 sources are untouched.

Seven fixture test methods added (PDF test skips unless the brain dependency is installed). No paid access or automatic publishing.


## Increment 3 — owner-operated independent Knowledge Library

The private library does not depend on Notion, and does not replace the current browser Brain. The following setup commands are for a local Mac or Linux terminal with Python 3.11+ and an authenticated clone of the approved branch. A local filesystem is recommended; do not put SQLite on a shared/network drive.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[brain]'
export YELSKY_LIBRARY="$HOME/YELSKY_KNOWLEDGE"
python -m research.knowledge_library --root "$YELSKY_LIBRARY" init --registry docs/blueprint/FEATURE_REGISTRY.csv --coverage docs/blueprint/FEATURE_SOURCE_COVERAGE.csv
python -m research.knowledge_library --root "$YELSKY_LIBRARY" status
```

Bootstrap creates owner-only inbox, originals, extracts, manifests, index, datasets, exports, backups and quarantine folders, a separate SQLite index, and a feature-queue JSONL snapshot derived from the authoritative registries. Re-running it preserves any existing queue. If an existing directory is not private, initialization refuses it; choose a new directory or inspect and correct permissions yourself. Empty library status is expected on first setup. A queue record is not an acquired document.

Place authorized originals under originals (not in Git). Keep acquisition/rights evidence and original hash in an original manifest. After rights review, use the extraction CLI documented above; output to a fresh directory such as "$YELSKY_LIBRARY/extracts/batch-001". Run document parsers with isolation/resource limits, then inspect the extraction audit and original pages. Only then ingest the reviewed JSONL using:

```sh
python -m research.knowledge_acquisition ingest --manifest "$YELSKY_LIBRARY/extracts/batch-001/reviewed.jsonl" --root "$YELSKY_LIBRARY/extracts/batch-001" --db "$YELSKY_LIBRARY/index/knowledge.sqlite" --registry docs/blueprint/FEATURE_REGISTRY.csv
python -m research.knowledge_library --root "$YELSKY_LIBRARY" search --query "cost of capital" --feature YEL-DEALS-005
```

SQLite FTS5 now provides tokenized, ranked BM25 search. An external-content index references existing passages and triggers index new inserts atomically with intake. It backfills prior passages on first FTS initialization. Results include source/page/version/feature provenance, exclude expired/revoked/superseded versions, and explicitly identify source text as untrusted. Search is lexical, not semantic; FTS terms do not guarantee relevance or correctness. FTS5 is required for this bootstrap; the original CLI remains available without it. No retention purge, automatic backups, local model, HTTP endpoint, Notion sync or live research acquisition is enabled. Never expose the private DB via Cloudflare or commit it. Back up originals, manifests and the SQLite DB using a consistent SQLite backup or a stopped process to encrypted local storage; the backup directory alone is not a backup mechanism.

Next gates: owner-side smoke test of library initialization, export, browser import and review-expiry behavior; actual corpus inventory and rights review; controlled source-specific acquisition with zero-cost quotas; parser sandbox and table/formula verification; reviewed semantic embedding model/license and FAISS benchmarks; evaluate an optional owner-only semantic retrieval path; independent calculation validation. The current Brain bridge is a manual, lexical snapshot workflow and does not replace the owner's private SQLite library. Notion remains optional and must not be required by ingestion or retrieval. Preserve its existing catalog without paid upgrades.

## Increment 4 — reviewed private snapshot bridge to Brain

Export a bounded JSON snapshot from the owner-only library for the existing browser Brain. The export contains only current, non-revoked passages whose local-processing review is still valid. It preserves source URL, feature IDs, page, version and an untrusted-source label; reviewer notes and rights evidence are not included.

```sh
python -m research.knowledge_library --root "$YELSKY_LIBRARY" export-brain --output "$YELSKY_LIBRARY/exports/brain-index-2026-11-28.json" --feature YEL-DEALS-005
```

Choose a new output filename for each export; existing export files are never overwritten.

In the Research terminal, use **Import private index** and select that file. The browser accepts the existing Brain index format, stores the snapshot only in local browser storage, and removes KAE sources after their review date when the saved index is restored. Re-export and re-import after renewing reviews or adding/revoking documents. Keep the export inside the private library's `exports` directory; it is not encrypted by this tool, so use encrypted device storage and remove exports when no longer needed. Brain's existing AI draft actions may send selected passages to the configured provider only after the user clicks them. No network acquisition, automatic AI call, shared/cloud database, or deployment is enabled by this bridge.

Exports fail closed above 1,000 documents, 15,000 passages or the browser's 20 MB file limit. Use a feature filter to make a smaller reviewable snapshot. This does not replace the user's on-device corpus and permission review; no real corpus was used in tests.



## Increment 5 — OCI Brain runtime groundwork

The current local KAE library and manual browser snapshot bridge are the validated implementation boundary. OCI is a proposed later private runtime for Brain/KAE, not an existing deployment. Cloudflare remains the current application/edge layer. The local library remains the source of truth until a separate copy/synchronization design is approved. No OCI resources, cloud corpus, public API, or cloud-hosted AI calls are enabled by this planning increment.

See [ADR-002](decisions/ADR-002.md) and [OCI Brain deployment stages](OCI_BRAIN_DEPLOYMENT.md). The next implementation gates are: verify and smoke-test the owner-controlled local corpus; establish source rights and expiry/revocation handling; inspect actual OCI inventory and regional pricing; set a cost ceiling; define private API transport and identity; then build an isolated, read-only pilot with restore and rollback tests. Do not provision resources or copy corpus data until those gates are met.


## Increment 6 — read-only local readiness diagnostics

The `research.knowledge_library doctor` command checks library placement, owner-only permissions, SQLite integrity, required KAE tables, FTS5 availability, and aggregate index status. It is read-only and prints no document text or filesystem path. A nonzero exit means the library is not ready for a cloud-copy or service-pilot step. See [Local KAE readiness and smoke-test record](LOCAL_KAE_READINESS.md). This check does not verify source rights or extracted content accuracy; those remain owner-reviewed gates.
