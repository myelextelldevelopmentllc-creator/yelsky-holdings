# YELSKY web release, December 19–26, 2026 UTC

Target a verified cutover by December 26 at 02:33 UTC. This is a seven-day execution plan. The finish line remains every approved feature working on the hosted application. The current evidence does not support a seven-day completion forecast.

## Scope and evidence

Use the [Master Blueprint](blueprint/MASTER_BLUEPRINT.md), [approved expansion](blueprint/V03_APPROVED_SCOPE.md), [528 feature IDs](blueprint/FEATURE_REGISTRY.csv), [source mapping](blueprint/FEATURE_SOURCE_COVERAGE.csv), [sprint matrix](blueprint/SPRINT_FEATURE_MATRIX.csv), [walkthrough backlog](RELEASE_BACKLOG.md) and [Imperial Graphite](design/DESIGN_BASELINE.md). Reconcile unmatched requests before closing scope. Preserve all 13 modules, including P2 and P3. A blocked item stays open.

At e67cb82 the registry had 35 P0, 186 P1, 299 P2 and 8 P3 items. The recorded 86 partial and 442 planned statuses lag implementation. They are a scope inventory, not a measured completion percentage. The validator matched all 528 IDs and 224 source rows. The [development checkpoint](blueprint/DEVELOPMENT_STATUS.md) describes the US equity workbench and pilot boundaries. The [coordination ledger](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132) and open PRs provide newer evidence. Verify changes on current main before starting another implementation.

The existing app includes scans, company research, models, news, calendar, journal, watchlist, paper ledger, charts and terminal tools. Local tests can exercise these with fixtures. Identity, FX, accounting, corporate actions, international evidence, quant, exposure and AI have bounded pilots. Require hosted evidence before marking any of these complete. The December 4 refresh failed the GLEIF clock assertion. PR #168 restored reproducible checks. PR #167 fixed SEC share links and rejected mismatched issuer or accession paths. Neither merge establishes deployment.

## Daily work and exit checks

| UTC | Deliverable | Evidence required |
|---|---|---|
| Dec 19 | Restore reproducible CI, verify SEC links, start the common shell, audit disabled jobs and deployment dependencies | Browser, Python and Worker results on exact revisions. Identify enabled sources and publication restrictions. |
| Dec 20 | Complete the core data path and provider controls. Review #162, identifiers, delistings, FX, accounting, split and dividend history, timestamps, revisions, budgets, retries, fallback and coverage | Reconcile three issuers per pilot to dated originals. Test duplicates, stale inputs, missing fields, quota exhaustion, revisions and absence of look-ahead. |
| Dec 21 | Complete the web migration across Terminal, equity intelligence, valuation, deals and Lab. Review #163. Replace remaining old screens, chart styles and navigation while retaining essentials | Map every old route, tab, control, keyboard shortcut, saved workspace and export to the new UI. Test 390 px, desktop, zoom, focus, system theme, print and reload. |
| Dec 22 | Connect corporate exposure, global macro, international filings, news, Atlas and transport. Review #124, #125, #130, #139, #148, #156 and #158 for overlap | Validate direction, units, licensing, event and publication dates, attribution and revision history. Verify missing coverage and denied feeds without synthetic substitutions. |
| Dec 23 | Finish portfolio and risk, quantitative research, digital assets, benchmarks, alerts and paper outcomes. Review #159 | Independently reproduce dated returns, fees and benchmark math. Include failures, delistings and no-trade cases. Check alert deduplication and account isolation. |
| Dec 24 | Integrate AI and knowledge graph, private storage and cross-device continuity. Review #141, #149, #150 and #157 in dependency order | Check citation provenance, refusal on unsupported claims, document isolation, account boundaries, migration, conflict handling, export, recovery and deletion. |
| Dec 25 to deadline | Reconcile the entire matrix, run full refresh and release rehearsals, cut over only validated artifacts, monitor the next refresh | Record build SHA, snapshot ID, source dates, coverage, desktop/mobile results, independent QA and rollback target. Recheck deployed routes, privacy, Worker responses and health. Report every missing capability. |

Work on independent items as soon as dependencies allow. At each handoff record feature ID, acceptance test, source and rights, PR/head, deployed URL and revision, expected and actual result, blocker and next action. Update the existing sprint matrix with verified evidence. Preserve prior status history and keep offline, merged and deployed evidence distinct.

## Production cutover

1. Verify provider rights for each field, storage, public display, export and reuse. Keep unapproved inputs out of both artifacts and caches. Confirm build limits, credentials and private bindings without exposing secrets.
2. Run registry validation, all Python tests, scripts/check_javascript.py and the four browser suites. Validate the full SEC build and inspect coverage, freshness, split-adjusted share provenance, source URLs and data gaps. Keep the original-document proxy disabled pending clearance.
3. Preserve the prior known-good artifact and private records. Rehearse rollback. Publish the reviewed build to the [existing Worker](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev). Remove old visual entry points only after their essential workflows work in the replacement.
4. Check refresh.json, anonymous research, owner-only writes, a second account denial, exports, restored settings, error states and the next scheduled refresh. Roll back if security, data integrity or essential workflows regress. A successful build alone cannot close the release.
