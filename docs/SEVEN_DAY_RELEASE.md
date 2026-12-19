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

## December 19 reconciliation

The December 13 master implementation audit mapped 170 IDs to related implementation or test locations and 41 to sampled synthetic observations. Neither measure establishes feature acceptance. The original feature, sprint and coverage registries agree on 528 IDs across 13 modules and 35 blueprint chapters. Keep the V8 and Imperial Graphite preview evidence separate from the production Worker and the implementation in this repository.

| Work | Evidence | What remains |
|---|---|---|
| Refresh precheck and UI | #168 restored the reviewed clock fixture and cloud browser compatibility. #169 introduced common Graphite styling and retained user preferences. | Verify the actual nine-workspace Graphite experience. The shared theme alone does not migrate that prototype. |
| Filing evidence | #167 checks issuer, directory, accession, filing date and missing sources. #171 removes original-document mirroring while preserving direct links. | Verify real issuer input through published report, including usability when no price is licensed. Keep SEC-reported shares separate from estimated capitalization. |
| Live service | #172 checks manifest status, type, timestamps and completeness. [Hosted check 50433108477](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50433108477) received HTTP 403. | Determine the intended Cloudflare audience and use an approved authenticated monitor if required. Never weaken Access to make a check green. |
| Data isolation | #173 separates the public SEC/listings build and deployment. Local optional providers remain available under their own controls. | Verify both exchange file licenses, provider-specific agreements, security acceptance and a rollback artifact. A data-reduced build is not feature parity. |
| Financial accuracy | #174 addresses conflicting dated cap inputs, evidence linkage and mismatched return intervals. | Verify source and export parity, delisted membership, stale quotes and missing debt. Require matched adjustment methods and show observation counts. |

### Required migration scenarios from the December 13 audit

- Compare the current scan export against the 29-column V8 reference. Check row counts, dates, sort order, units, evidence, exclusions and missing values. Test export from price and risk workspaces.
- Switch holdings without rebuilding the risk basket. Compare constituent weights and the basket ID before and after drilldown. Carry the selected country from Macro to Atlas.
- Reconcile all nine workspaces, 14 chart modes and ten Atlas views against the approved design and existing browser workflows. Test keyboard-only and phone navigation. Synthetic interactions remain design evidence only.
- Check statement, source, revision and export together after changing the cutoff. Preserve historical observations when an economic release changes within the same vintage. Surface unknown net debt and withhold unsupported per-share outputs.
- Require source-specific evidence before enabling AI retrieval, uploads or recommendations. Verify private account separation and cited abstention behavior.

The public preview is a design reference. Preserve the existing application as a rollback artifact during migration, then retire its visual entry points once equivalent essential flows pass in the redesigned app.

## December 19 Graphite release evidence

Use the [production app](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/) and its [manifest](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/refresh.json) for current coverage. The [staging address](https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev/) has separate browser storage. The fictional demo and historical designs are separate development references.

### Source and availability

[Import 50436910343](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50436910343) used the SEC ticker map, submissions and company facts. The December 19 UTC cutoff includes eligible filings before that date. Latest eligible fact and filing dates were both December 17. The raw import contained 6,460,440 selected fact rows. It matched 4,471 distinct issuers and 5,818 ticker associations to submissions with eligible USD facts. The historical universe is incomplete and these associations do not certify security type. Multiple symbols may represent one issuer.

The quality screen scored 771 ticker rows and growth scored 2,063. Price-dependent value, deep value and GARP had zero scores available. Missing closes and capitalization should be blank in downloads. Keep exchange data, pricing and news isolated pending provider-specific rights. For any new data source, preserve observation, publication and availability times, identify the reporting basis, and test missing and conflicting records.

**Microsoft check.** Enter MSFT in the financial monitor. Expect 7,426,194,552 reported common shares observed October 22, filed October 28 for the quarter ended September 30, 2026. The [SEC index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) belongs to that observation. Selecting Apple clears Microsoft's link. The report uses a previous-day eligibility rule. The October 28 filing first qualifies for the October 29 decision snapshot. Price estimates and reported shares have separate provenance.

### Acceptance record

| Scope | Verified evidence | Remaining work |
|---|---|---|
| Worker and data | [First production release](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50439125980) replaced the previous UI on the original hostname at 4be0522. Desktop and mobile Chromium exercised the monitor, export, SEC link, chart, scan and issuer switch. | Check the next scheduled import and remeasure cold starts. |
| Private records | The previous Worker had no D1 binding. Anonymous records access returned 503 and the disabled document proxy returned 403. Local notes retain their original browser keys. | Configure owner authentication and storage before claiming cross-device sync. Verify writes, second-account denial and restore without sending private records into public artifacts. |
| Charts | #185 introduced 14 GP views. Browser fixtures exercised daily inputs, weekly aggregation, matched returns, keyboard inspection and CSV. | Validate licensed historical prices, curve sources and adjustments. Sector counts measure issuer coverage. They cannot substitute for sector returns. |
| Atlas | [Production release #186](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50439790064) adds ten map and ledger views. Natural Earth v5.1.2 provides 1,081 reference ports, 893 airports and 15 named elevation points. Tests separate local observation dates from knowledge dates and zero from missing WDI data. | Resolve licensed traffic and commodity data, geographic completeness, terrain analysis and historical economic vintages. |
| Risk and evidence | #183 freezes a paper scenario across company drilldown. The user must explicitly rebuild to include new transactions. The scenario uses cash plus cost if any open holding lacks a price. | Verify dated marks, total-return adjustment, delisted membership, cross-currency treatment and full scenario coverage. |
| EQS export | #187 preserves the first 18 columns and adds CIK, cap amount, date, status, research mode and saved scores and ranks for three strategies. The fixture compares the exported rows to the source objects. | Obtain the V8 reference CSV for a complete header, order and value comparison. Preserve explicit reasons where the source can identify them. |
| Release process | #180–184 isolate the EDGAR build from other providers. A workflow checks the staged manifest and exact main revision, promotes the verified artifact and checks the production UI. The first prior version was ca38475c-1c4c-4817-8e75-8061ef3b4e96. | Rollback logic has fixture coverage. No production rollback was needed in the first cutover. Human QA and complete blueprint acceptance remain open. |

The scheduled run starts Tuesday through Saturday at 09:25 UTC. Each run checks coverage and recent filing dates. If a build fails before promotion the previous release remains in place. Review failed runs and source dates before replaying that day's build. The manual SEC run only prepares the private input. A separate candidate run consumes it and a successful candidate on the same main commit can then be promoted. A manual production run with no candidate only checks existing bindings and rollback state.
