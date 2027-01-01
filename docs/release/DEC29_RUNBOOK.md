# YELSKY · December 31 and January 1 engineering review

**NOT RELEASE READY** · 2027-01-01 15:12 UTC

## Latest combined engineering revision

[`00766d38603583bd1a67efdfa0e2fa9e8fe60a05`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/00766d38603583bd1a67efdfa0e2fa9e8fe60a05) on `global/dec31-policy-bounds` includes the earlier review and the subsequent serial corrections. Use **Engineering decision** in [the 528-row ledger](DEC29_FEATURE_EVIDENCE.csv) for this exact revision. No earlier acceptances transfer. **29/528 independently accepted**, 66 withheld, 433 without a sealed decision, 499 outstanding. **0/528 production verified.** No merge or deployment. These are engineering checks on archived and controlled inputs. The candidate has no new authorized SEC build.

| Department | P0 left | P1 left | P2 left | P3 left | Accepted |
|---|---:|---:|---:|---:|---:|
| AI and knowledge graph | 0 | 28 | 1 | 0 | 1 |
| Atlas and transport | 0 | 4 | 78 | 0 | 0 |
| Core platform | 20 | 2 | 0 | 0 | 0 |
| Corporate exposure | 1 | 25 | 9 | 0 | 0 |
| Digital assets | 0 | 0 | 0 | 8 | 0 |
| Equity intelligence | 3 | 3 | 36 | 0 | 0 |
| Global macro | 0 | 11 | 58 | 0 | 5 |
| Interface and Lab | 5 | 19 | 1 | 0 | 6 |
| News and alternative intelligence | 0 | 4 | 46 | 0 | 0 |
| Portfolio and risk | 0 | 0 | 20 | 0 | 5 |
| Quantitative research | 2 | 25 | 0 | 0 | 0 |
| Terminal and financial research | 0 | 48 | 11 | 0 | 6 |
| Valuation and deals | 4 | 3 | 24 | 0 | 6 |

Exact revision tests · 32 successful commands of 39 completed. Nonzero exits · issuer_evidence (exit 2), cash_replay (exit 1), javascript (exit 1), connected_isolated (exit 1), selected_python (exit 1), test_brain_tools_browser_retry (exit 1), browser_packet_vintages (exit 1). See [check history](DEC29_CHECKS.csv) for completed attempts. A running or absent test has no credit.

Latest changes · 00766d38603583bd1a67efdfa0e2fa9e8fe60a05 addresses page-size validation after independent QA found three discrepancies at 378f0a5cf541f00d9005d26b886f20df0d44228f. All 60 focused developer checks passed. Independent replay passed 29 repository tests and 69 controls. No calls to providers, permissions changes or additional workflow dispatch. The December 28 review expiry remains effective.

Independent acceptances on this exact SHA · YEL-BRAIN-019, YEL-DEALS-005, YEL-DEALS-013, YEL-DEALS-014, YEL-DEALS-019, YEL-DEALS-020, YEL-DEALS-021, YEL-MACRO-001, YEL-MACRO-002, YEL-MACRO-003, YEL-MACRO-027, YEL-MACRO-066, YEL-RISK-003, YEL-RISK-004, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009, YEL-TERMINAL-038, YEL-TERMINAL-039, YEL-TERMINAL-040, YEL-TERMINAL-041, YEL-TERMINAL-042, YEL-TERMINAL-043, YEL-UI-002, YEL-UI-003, YEL-UI-005, YEL-UI-017, YEL-UI-023, YEL-UI-024. The scope, supporting data dates, known limits and proof digest for each ID are in the corresponding Engineering columns. The last production SHA in the table is the last logged SHA from GitHub. No direct live read was available. No historical or synthetic check confers a current provider entitlement.

### Independent checks and unresolved findings

* The retained SEC replay has 5,807 ticker associations with 4,325 share receipts and 5,806 quarterly receipts. The share filing differs in 267 listing cases. All 17 filing controls passed. MSFT reported 7,426,194,552 shares on October 22, 2026. [SEC 10-Q index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm), filed October 28 for September 30. The archived issuer count is 4,460. Of these, 4,081 have 22,367 annual periods and 379 have none.
* YEL-TERMINAL-017 remains incomplete. YEL-TERMINAL-018 through YEL-TERMINAL-025 failed current-amount conflict checks. All 74,934 comparable current amounts and 72,258 source objects matched before the in-memory changes. Replacing one MSFT asset amount by an extra USD 100 million changed the displayed current ratio from 1.230327 to 1.230920. Increasing capex and decreasing stored FCF together by USD 100 million also passed the reader. Worker 02 owns this path. See [the handoff](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8268504067). No stored evidence was modified.
* The full-period recheck withheld 5,263 undated interest coverage ratios. The 408 figure below refers to the narrower latest-period comparison. The two source audit commands failed on the retained publication. The remaining 18 of 20 focused checks passed. Other commands are recorded separately in DEC29_CHECKS.csv.
* Five macro workflows passed on retained observations. The checks included 216 WDI profiles, 64,800 profile changes, 9,072 screen results, 190 country-years, 306 subgroup histories and 7,296 BLS values. The six technical studies used actual historical Fed and TWSE observations. The issuer wrapper used controlled issuer inputs. All 630 exported FX cells, 70 benchmark rows and 261 cursor values agreed. These results cover analytical functions. They establish neither live prices nor volume or global price entitlements.
* At the PR audit checkpoint, 32 open PRs had 23 successful browser checks, eight without a head check and [one failed upload](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089/job/156068887425). PR #322 hit artifact storage quota on December 20. December 31 artifact uploads succeeded. Current account capacity and headroom remain unverified. None of the 32 had a formal GitHub review on its head. Independent evidence here comes from separate QA agents. Seventeen open heads were ancestors of this candidate and 15 were on separate branches. A different path is a comparison task, not proof that its behavior is missing.
* The 458 commits after main change 713 paths with no changes under .github/workflows. Matched all 1,606 tracked files to the engineering source archive (SHA-256 d86926c3a5bc73faca2d0f9587ed2b28b3d32b213bb242e5900dbd405377a5a7). The wheel has 203 entries (36e19760a3a6582a2dad903798bdb3a26e111402375de715cecf3e1b160f4bbb). Only index.html and design.css differed in the 4,497-file local replay. The assembled HTML has SHA-256 a635401b7e23e639be3953aaead0933b513d0fe016b045e9a69a9b1f1143d643. Neither package is a release artifact.

### January 1 rechecks of the December 31 archive

* On `00766d38603583bd1a67efdfa0e2fa9e8fe60a05` the unmodified JavaScript rerun passed all 328 files. The initial invocation and an isolated rerun remain failed on the train test. Read javascript_retry separately. The 925 Python pass on 1228f25ddf7a belongs to that earlier SHA.
* All seven archive and seven controlled-fault browser checks passed on the latest engineering SHA, including 320, 390, 1280, 1440, 1920, 2560 and 3440 px. The Monitor CSV retained 5,807 rows. All 29 fields agreed for 50 displayed results of 768 quality matches at each width. Chromium reported zero page and console errors in this receipt exercise. These are retained inputs and deliberately varied tests. No fresh EDGAR download or live Worker read.
* Keyboard QA confirmed MSFT was withheld at the October 27 cutoff, available on October 28 and switched to the distinct AAPL share filing and back without a stale link. Independent valuation review covered seven widths, 302 sponsor schedules, six projections with historical terms, 58 WACC cases, 75 sensitivity cells in three downloaded workbooks, 42 Treasury repricings and 24 additional bullet cases. Prices and terms are dated. No claim of up-to-date market data or of access to the original Treasury PDFs.
* The current source register has 224 entries. The December 31 diagnostic covers 40 operations (17 samples, 14 metadata-only, five series, EIA 403, WTO 400, a retiring service and a rights restriction). The remaining 184 have no result from that run. The registry and credential references provide no blanket right to redistribute. None of the three pilot policies is currently eligible. Verify both account capacity and the source-specific permissions on the approved runner.

### January 1 restart · isolated corrections

The restart preserved the 17 accepted, 11 withheld and 500 outstanding decisions at evidence head d607926ea93d3f914649205461ac703f0a173c3e. Only the exact frozen engineering proofs update the count above. All 35 critical rows have withheld decisions. The later unmodified Brain and Financials Chromium retries both passed with external traffic blocked. Earlier timeouts remain in the record.

* YEL-CORE-011/018 · global/jan01-shared-budget `78676f40675a4e5fa19be5855edb909e7f0b425b`. Independent QA found early dispatch after a failed hold, autocommit, clock reversal and interrupted response entry on prior iterations. The revised code requires durable transaction control, reserves before dispatch and leaves a pending guard when the response cannot be reconciled. Passed 45 repository tests, 69 historical controls and 55 independent scenarios. Further probes covered 16 faults, 14 timing cases, 17 other observations, 8 connections, 7 SQLite settings, 9 acquisition and 10 clock cases. Receipt SHA-256 58c2122ed76ea6098b2bd2277a360bac9a9b4e45dc9b0947cf3c0c9b1a08bef6. Requires the same dedicated persistent SQLite authority and stable account alias. Pending guards require manual reconciliation after interruption. No multi-host, D1 or workflow budget, bytes, storage, provider or TLS acceptance. CoinGecko Demo remains a metadata diagnostic. TLS 1.3 and field rights remain gated.
* YEL-EQUITY-008 and YEL-QUANT-027 · global/jan01-short-window `5499d5398c444c2bca996ed713ffab6e95b21f35`. The first arithmetic replay failed 16 of 423 cases. The next revision still failed eight of 134 chronology cases. The final independent worksheet checks passed 423/423 and 134/134, 11 Node checks, seven Chromium widths, 231 rendered comparisons and 10 extra states. Receipt SHA-256 559d7cdeb25dc6f4af91e1a8c8d9db415ebe3c16a4ebf5c023372693b2da5c48. No live short-interest coverage, automatic adjustment history, market calendar or delivered alerts inferred.
* [Custodian packet](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/ebe7c8132138d5c5a5197ae46c8951861c8b5790/docs/release/2027-01-01/README.md) · Worker 02 YEL-TERMINAL-018 through 025 and YEL-DEALS-001, Worker 04 YEL-RISK-006, Worker 09 YEL-CORE-020 and YEL-UI-028. Independent reproduction verified the three proposed files byte for byte. The first annual patch broke a legitimate amendment. The final version preserved all 4,460 issuer packets, rejected 18 of 18 altered amounts and passed 252 amendment controls. An independent one-dollar test withheld 18 of 18 contradictions while retaining 144 sibling controls and 18 clean retries. The bootstrap fixed the seed 77 loss count from 1,498 to 478 of 2,000. Independent recheck of 96,000 paths found zero remaining loss or percentile sign disagreements. Local symbols recovered 449 missed listings in each of two snapshots. The same 48 JS files passed 139/139 before and after, demonstrating why the separate negative controls matter. Custody SHA-256 74fa35d2f9f8c4cd5f00650d260c2c9ea95085d9d7126186163fc302c4693915 and additional controls 146e0290590cdff423e2975028f1425fd40cf3b46e7213ad28af0c3b6448e0c2.
* A temporary index combined both branches and all three custodian proposals against the exact frozen base. Tree `70c9ae6fa0408045df6175a540597b0776dc7feb` changed 12 paths. The offline rehearsal passed 45 Python and 150 Node tests in 53 JS files with zero skips. It is an unpublished tree and carries no release approval or acceptance credit. Owners retain their paths.
* Quota remains unconfirmed. The January 1 GitHub metadata check still listed 18348345362 with expiry 17:30:22 UTC on January 1 and 18348331646 with expiry 17:33:22 UTC on January 2. No hosted dispatch, new application PR, provider request or deployment. A recent successful scheduled run cannot establish account-level free capacity.

### Test maintenance on separate revisions

The first full JavaScript attempt failed at test_connected.mjs and the isolated check also failed. Test initialization took longer than the one-second safety margin for an artificial clock. At `25c13a12457e8567af7aa63ab1b690b30c97c317` the clock now starts before the first reservation. Independent checks reproduced the parent failure with a 1,605 ms startup delay. The new test passed with and without the delay and checked the final millisecond of both throttle windows. The Worker is byte-identical. The two failed commands remain in the ledger.

The December 31 archive test at `16e98507ef0f4dcdc9baa16be569d30ebb472a63` passed 1440 and 320 px before a 390 px navigation timeout. Its standard fixture passed seven widths. The subsequent testing-only worktree `cfc6f8e80c058c0ac6c523e3757f053d197b4247` adds a separate browser regression for missing and different financial build IDs while preserving explicit comparative access. 3 successful commands of 3 completed. Nonzero exits · none recorded. No change to the runtime. No reviews transferred to a different revision.

### Release custody

The current engineering build fails the release gate. Keep the hourly automation stopped. Before any dispatch, reconcile the exact reviewed branch and main, confirm free capacity, current entitlement and independent acceptance for all 528. Obtain approval for the exact release commit. If that commit changes, replay the acceptance checks. The release custodian must capture the actual live Worker version and current bindings immediately before promotion. The last logged version 05a8c892-2525-4489-b3e9-a305c40846cd is only a provisional rollback reference.

Use the approved main SEC build and eligible source_run with graphite-financials. Verify the new verified-graphite-site artifact against the reviewed commit, asset digest, source vintage, maximum age, checksums, issuer evidence and privacy boundaries. Confirm stage first on the existing Graphite target. Check the MSFT and AAPL share and quarterly links separately, ticker switches, filing cutoff, original document denial, 29-column screen export, notes permissions and encrypted two-device recovery. After separate production approval, use graphite-cutover with that exact eligible candidate run. Recheck the public manifest, user workflows, access and next scheduled refresh. Preserve the original bindings. On critical regression use the guarded rollback for that run only if its deployment is still current. Verify restoration. Never use refresh-site to replace Graphite.

## Previous integrated review

[`a954d5f5d2827c88289480454ee4ea43faf9a38d`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/a954d5f5d2827c88289480454ee4ea43faf9a38d) is the earlier integrated review build on `global/dec29-wdi-population`. It includes the financial, provider, report and population corrections described below. Filter the [528-row ledger](DEC29_FEATURE_EVIDENCE.csv) by **Follow-up decision** to reproduce its own numbers. Only exact-head independent results count. No merge, staging or release authorization.

| Review status on this later build | IDs |
|---|---:|
| Independent acceptance | 29 |
| Reviewed and withheld | 60 |
| No sealed decision | 439 |
| Still outstanding | 499 |
| Production verified | 0 |

Accepted IDs on this build · YEL-BRAIN-019, YEL-DEALS-005, YEL-DEALS-014, YEL-DEALS-019, YEL-DEALS-020, YEL-DEALS-021, YEL-MACRO-001, YEL-MACRO-002, YEL-MACRO-003, YEL-MACRO-027, YEL-MACRO-066, YEL-RISK-003, YEL-RISK-004, YEL-RISK-006, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009, YEL-TERMINAL-038, YEL-TERMINAL-039, YEL-TERMINAL-040, YEL-TERMINAL-041, YEL-TERMINAL-042, YEL-TERMINAL-043, YEL-UI-002, YEL-UI-003, YEL-UI-005, YEL-UI-017, YEL-UI-023, YEL-UI-024.

| Department | P0 left | P1 left | P2 left | P3 left | Accepted |
|---|---:|---:|---:|---:|---:|
| AI and knowledge graph | 0 | 28 | 1 | 0 | 1 |
| Atlas and transport | 0 | 4 | 78 | 0 | 0 |
| Core platform | 20 | 2 | 0 | 0 | 0 |
| Corporate exposure | 1 | 25 | 9 | 0 | 0 |
| Digital assets | 0 | 0 | 0 | 8 | 0 |
| Equity intelligence | 3 | 3 | 36 | 0 | 0 |
| Global macro | 0 | 11 | 58 | 0 | 5 |
| Interface and Lab | 5 | 19 | 1 | 0 | 6 |
| News and alternative intelligence | 0 | 4 | 46 | 0 | 0 |
| Portfolio and risk | 0 | 0 | 19 | 0 | 6 |
| Quantitative research | 2 | 25 | 0 | 0 | 0 |
| Terminal and financial research | 0 | 48 | 11 | 0 | 6 |
| Valuation and deals | 4 | 3 | 25 | 0 | 5 |

Still outstanding by original route · Deferred access 2, Provider review 243, Security review 30, Service access 20, Standard 189, Visual review 15. These routes are review requirements. They do not mean every item is externally blocked. See the latest combined review and post-review corrections below for SHA-specific tests and limitations.

## December 31 source and regression evidence

The scheduled [main release](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/53008070581) used `1404e8518814e44c7eace4f42d16ac24e991f2b6`. The log identifies staging version `d59077f3-abd1-46dc-a97b-096bc57eaa88` and production version `05a8c892-2525-4489-b3e9-a305c40846cd`. Reconfirm the current [live site](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/) and its bindings before treating this as a rollback target. No change in this review was staged or deployed.

* Verified archive 18348331646, SHA-256 `bd38d00867b7b1c48707a4289883fdd6b6b94efa4cb405ef5529846ce0e25a33`, snapshot `0e7ca77d0a48fdbe0ce7828f77011b116632c1de150076119aa0b0bf0b57ae16`. Source retrieval on December 31 at 17:26 UTC. The latest facts and filings are December 30. The historical HTML rebuild matched byte for byte. The later comparison embeds the same payload in the review UI. It cannot demonstrate a full independent SEC rebuild.
* The archive matched 4,460 issuers, 5,807 ticker associations, 4,325 share indexes, 5,806 quarterly indexes and 5,208 dated event calculations. Microsoft reported 7,426,194,552 shares on October 22 in [the filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) filed October 28, period ending September 30. Market prices were null and news unavailable.
* [Provider report](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/53031465070) 18357236752, SHA-256 `ceec89575b57ba9481ded9e33129f4678892847191c65fb60da5309bd4218e04`. December 31 at 20:14 UTC. 34 series. Direct EIA returned 403, WTO 400. Neither proves a rejected credential. A sample or API response does not grant redistribution rights.
* Input 18348345362 is 363,950,110 bytes, larger than the 32 MiB cloud file importer limit. The separate staged file was unreachable. The recorded expiry is January 1 at 17:30 UTC. Do not assume artifact retention or delete prior release evidence. Obtain the approved source snapshot in an authorized environment capable of reading the full package. Retain source and filing cutoffs.
* [Invocation history](DEC29_CHECKS.csv) on `a954d5f5d2827c88289480454ee4ea43faf9a38d` has 289 attempts, 252 distinct successful checks on the latest invocation and 35 nonzero. 140 of 222 distinct standalone browser checks or enclosing test groups passed, 49 outstanding without an exit. Multiple scripts share some enclosing groups. The feature decisions above count independent evidence only.
* Latest nonzero checks · browser_forecast_review, browser_fund_disclosures, browser_generation_mix, browser_grant_review, browser_hedge_candidates, browser_innovation_records, browser_intraday_sample, browser_issuer_coverage, browser_issuer_directory, browser_issuer_journal, browser_legacy_packet_pairing, browser_listing_reader, browser_macro_evidence, browser_market_activity, browser_operating_screens, browser_option_risk, browser_owner_pairs, browser_ownership_events, browser_packet_vintages, browser_policy_series, browser_port_activity, browser_portfolio_reports, browser_position_reports, browser_price_notifications, browser_price_window, browser_project_records, browser_proxy_review, browser_public_awards, browser_public_health, browser_publication_trends, browser_published_markets, browser_release_analysis, browser_review_graph, test_command_desktop, test_filing_layout. Review initial load timeouts and original failure logs. The filing layout helper also runs under the terminal browser suite. A standalone discovery exit 5 remains visible.
* Independent Risk replay covered seven widths, 154 transactions and 1,069 monetary comparisons, plus 2,272 FX checks in a separate H.10 projection. YEL-RISK-001/015 remain open with Worker 04 for overspending, overselling and numeric overflow. The unmodified report lacks the H.10 packet.

### Branch-only corrections after the combined review

* `6ecfcce2826e781a57fa47f02b633299220c19bc` on audit/dec29-segment-multiple. Reject zero segment multiples without conflating them with zero EBITDA or ownership. Independent browser checks covered 37 SOTP edits, 14 zero boundaries, seven zero-multiple rejections, 32 LBO cases and 28 direct return cases across seven widths. Very small proceeds may round to 0.00 in millions. No acceptance transferred to YEL-DEALS-003 or 004.
* `09e8999f9045ff022172f8c7227f6e14a9a7d06f` on global/dec31-cme-window. YEL-ATLAS-055, YEL-CORE-009/010. Reject duplicate and malformed activity records, withhold dates before receipt and prevent old windows being published under fresh timestamps. 19 Python tests, five Worker cases, two JS files, 23 response controls, 33 display checks and 36 Worker path checks passed independently. The retained value was 40 through December 30. Raw event validation and service disruption evidence are still required.
* `db7501e4e013c3fde891755caf6dc39ea2500363` on global/dec31-customs-identity. YEL-ATLAS-059 and YEL-CORE-008/009/010. Customs row identity, USD, HS and as-of controls. Both customs and Schedule D JavaScript suites passed. The 46-district directory is not a dated merchandise series. Real DataWeb flows and source reconciliation remain open.

### Additional December 31 findings and corrections

* On the review SHA, the December 31 replay passed at 320, 390, 1280, 1440, 1920, 2560 and 3440 px. 26 EQS exports checked across 29 columns, 1,107 rows including repeated screens, plus 5,807 monitor rows. Distinguish 267 differing share and quarterly accessions by listing from 227 by issuer. These results test archived disclosures. They do not verify reingestion, the current live endpoint or every source amount.
* The full issuer audit rejected ABAT on June 30, 2023 because the cash inputs came from different filings. The annual replay returned exit 1 for 15,729 of 22,367 periods across 2,990 issuers. 15,320 lacked duration evidence, 404 had different receipts and five had negative payments. The SAH static archive CSV implies USD 717.3 million FCF using negative capex. The review monitor and its export withhold this value. Resolve with Worker 02 and Core from the original SEC archive.
* The December 31 source audit found 40 provider outcomes including five series-producing checks, 17 samples and 14 metadata responses. The three registered pilot policies expired December 28. Enforce provider-specific limits and quota cooldowns before enabling any operation. CORE-011/018/019 remain open. The five then-listed Actions artifacts totalled 394,067,661 bytes. These counts do not establish remaining account quota. No extra workflow, deletion or spend.
* `c5dc9a93ceb976a1e8e22b869e6989beba7f5799` on terminal/dec31-published-restore. YEL-UI-025/026, YEL-MACRO-013 and YEL-CORE-008. Cold FX restore recovered the December 18 ECB edition. Warm restore retained the December 18 H.10 GBP/JPY choice across seven widths. A blocked resource generated a console error. No app page errors. These tests used a documented projection of the dated agency fields.
* `dbb134a54d3a8bcb69c5764b6e1f599143290096` on audit/dec31-cash-resolution. The early correction at `505c5a298f44ecb6146bf75e7042936212b9eeaa` failed 20 of 580 buyout cases. Its successor `6044a9467322035eaed0e8feabf0c3be9d1b0372` fixed buyouts but still failed 324 of 1,462 segment cases. The final independent numerical replay passed 580 buyouts, 1,462 segment valuations, 22 signed displays, four invalid segment cases, 252 sponsor return scenarios and eight invalid controls. Developer browser runs at the original 4.5-second action threshold timed out under load. The checks on this branch remain separate from the reviewed SHA.
* `779cfb892106509d4f2df79dcf29b67b5006c32c` on global/dec31-indicator-cutoff. Public indicator and connection views share an opt-in report-date filter. 365 receipt cutoffs checked, 364 earlier dates withheld all automated fields and December 31 retained 34. The dated EIA fallback uses the release known on the selected date. 61 same-month variants, 10 invalid dates, five invalid receipts and seven independent JS files passed. The developer Chromium test passed across seven widths. Packaging and installed assets passed, as did 85 audits, 19 targeted JS cases and 17 filing tests. The same archive failed the two raw SEC checks above.
* `81b018b3e13198389d03aafc8e72efffa85fee4d` tests the DCF suppression warning and workbook exclusions on swapped annual statements, retaining period, issuer and recovery assertions. `adffb75461ae14fb277a79781862ca818832d47c` requires proven matching annual starts for YEL-DEALS-023 and YEL-TERMINAL-030. Example AMTX previously showed an unsupported ratio. The original dates and reported amounts must be preserved when the ratio is withheld. These corrections do not alter the frozen totals.

### Later branch evidence with no acceptance transfer

* The seven real archive runs and seven separate synthetic fault runs passed on `a954d5f5d2827c88289480454ee4ea43faf9a38d`. Missing links, issuer swaps and same-day exclusions are covered. The 17 filing tests passed. No new source receipt or production proof is inferred from these checks.
* YEL-TERMINAL-017 through YEL-TERMINAL-025. Independent QA found that changing one amount in a legacy packet could change financial ratios when a different field matched. No actual stored record was altered. Worker 02 should reconcile every overlapping current-year field with the independently loaded summary before use and preserve separately identified historical amendments. Amount, source tag, accession, filing day, issuer and period all matter. Keep a regression for an altered MSFT current asset value and for a capex change paired with a matching derived cash flow change.
* The full legacy issuer recovery at `81b018b3e13198389d03aafc8e72efffa85fee4d` timed out at the first archived model selection. A longer replay exposed an obsolete expectation of five years in addition to the expected rejection of swapped inputs. The standard fixture passed all seven widths. On `16e98507ef0f4dcdc9baa16be569d30ebb472a63` the archive check requires exactly FY2024–2026 MSFT revenue, USD 245,122 / 281,724 / 331,839 million, July 29 filing 0001193125-26-323660, three omitted periods, no DCF sheets and an explicit warning. The five-year synthetic fixture assertion remains. 3 successful commands of 4 completed. Nonzero exits · swap31 (exit 1).
* At `adffb75461ae14fb277a79781862ca818832d47c` one test expected a ratio without fiscal starts. Its successor `1228f25ddf7a131a8d7649fcaa32390466ba5d3b` preserves the 10× assertion on a dated pair and adds an undated rejection. Independent controls passed all 39 checks in 15 Node files, the 16 coverage controls and seven export checks. Across the 5,807 listing replay all 408 undated ratios were withheld. The digest of each of 481 unaffected outputs stayed fixed, along with all 2,784 credit results. A real positive receipt with both dates is still needed.
* The targeted engineering build at `1228f25ddf7a131a8d7649fcaa32390466ba5d3b` passed 17 of 19 commands, including all 22 targeted JS checks, 17 filing checks, 85 Python audits and 19 provider and input tests. The two failures were issuer_evidence and annual_cash_replay on the archived input above. No full-suite success is claimed. The additional full JavaScript check passed on this revision. All recorded commands · 19 successful commands of 22 completed. Nonzero exits · issuer_evidence (exit 2), cash_replay (exit 1), selected_python (exit 1).
* On `dbb134a54d3a8bcb69c5764b6e1f599143290096` the first two browser navigation attempts timed out. A diagnostic with extended timeouts passed with all sponsor assertions intact. On the intermediate 2d17dddbd1ba2b985e54953c15c7cf5003ae9168 the parser hit its deadline and the supplementary equity-value browser test had seven width timeouts. The separate 14 parser checks passed. Preserve the original failures.
* `378f0a5cf541f00d9005d26b886f20df0d44228f` on global/dec31-policy-bounds follows the data audit for YEL-CORE-009/010/011/018. The endpoint policy and request review now both constrain the query, size and timeout. Ambiguous JSON is rejected. A 429 defers new reservations on the same policy across SQLite connections, including across midnight. The development WDI sample remains expired. The unchanged independent control found that separate stores do not share a budget. Cross-service account limits still require verification. 18 successful commands of 20 completed. Nonzero exits · issuer_evidence (exit 2), cash_replay (exit 1).
* All 4,497 site files matched the retained archive. It was built on main, has no current asset seal and failed the three-hour freshness requirement at 20:32:02 UTC on December 31. Do not patch its manifest, advance its clock or use it for promotion. The 363,950,110-byte original input artifact 18348345362 is beyond the available import limit. Its listed expiration is January 1, 2027 at 17:30:22 UTC. Use the authorized build runner with the exact input, or recover an eligible replacement through the existing SEC workflow after approval. Five unexpired artifacts totaled 394,067,661 bytes at the last GitHub check. That does not establish account capacity. No artifact was deleted or new run triggered.
* All revisions above are review branches only. Direct access to the Worker and the external artifact host was blocked by the cloud environment. The published Worker ID is from an existing run. Verify current production and the last known good rollback ID through the authorized custodian before scheduling any release.

## Earlier frozen candidate · original QA columns

[Candidate](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/1a6d05e79e2e47a4e7a9185ddac5793e3adf8b9f) `1a6d05e79e2e47a4e7a9185ddac5793e3adf8b9f` has **22/528 independent acceptances**, 506 outstanding and **0/528 production verifications**. Of the remaining IDs, 21 have independent decisions withholding approval and 485 have no sealed independent decision on this SHA. There is no release approval on this revision. Main at the audit was `1404e8518814e44c7eace4f42d16ac24e991f2b6`. No deployment was performed. No new billable action was requested.

The [528-row ledger](DEC29_FEATURE_EVIDENCE.csv) lists every ID exactly once with implementation mapping, dependencies and scope. Filter “Independent approval on this candidate” to No for the exact outstanding IDs. The original totals are 35 P0, 186 P1, 299 P2 and eight P3. Remaining counts are 35 P0, 173 P1, 290 P2 and 8 P3. Gate assignments for outstanding work are 2 Deferred access, 243 Provider review, 30 Security review, 20 Service access, 196 Standard, 15 Visual review. These indicate routing, not that all implementation work is complete.

| Department | P0 left | P1 left | P2 left | P3 left | Accepted |
|---|---:|---:|---:|---:|---:|
| AI and knowledge graph | 0 | 29 | 1 | 0 | 0 |
| Atlas and transport | 0 | 4 | 78 | 0 | 0 |
| Core platform | 20 | 2 | 0 | 0 | 0 |
| Corporate exposure | 1 | 25 | 9 | 0 | 0 |
| Digital assets | 0 | 0 | 0 | 8 | 0 |
| Equity intelligence | 3 | 3 | 36 | 0 | 0 |
| Global macro | 0 | 11 | 59 | 0 | 4 |
| Interface and Lab | 5 | 19 | 1 | 0 | 6 |
| News and alternative intelligence | 0 | 4 | 46 | 0 | 0 |
| Portfolio and risk | 0 | 0 | 19 | 0 | 6 |
| Quantitative research | 2 | 25 | 0 | 0 | 0 |
| Terminal and financial research | 0 | 48 | 11 | 0 | 6 |
| Valuation and deals | 4 | 3 | 30 | 0 | 0 |

## Independent acceptance on the frozen candidate

| Permanent ID | Feature | Verified scope |
|---|---|---|
| YEL-TERMINAL-038 | RSI | RSI. Wilder relative strength on the dated FX series, using changes after the seed period. |
| YEL-TERMINAL-039 | MACD | MACD. SMA-seeded 12 and 26 observation exponential averages, signal 9 and histogram. |
| YEL-TERMINAL-040 | Bollinger bands | Bollinger bands. Arithmetic mean with two population standard deviations around the trailing observations. |
| YEL-TERMINAL-041 | ATR | Wilder average true range (14 sessions) in GP, using dated index-point observations through the inspected day. |
| YEL-TERMINAL-042 | Beta | Beta of dated matched simple returns against a separately selected reference currency. |
| YEL-TERMINAL-043 | Volatility | Volatility. Annualized sample standard deviation of daily log returns with a 252-observation basis and sparse inputs withheld. |
| YEL-MACRO-001 | Country profiles | Public country profiles with annual WDI observations, merchandise balances, trend charts, sources, exports and Atlas linkage. |
| YEL-MACRO-002 | Country comparison | Annual WDI comparison of countries and territories, trends, signed changes, source-dated cohort and CSV. |
| YEL-MACRO-003 | Economic screening | Annual economic screening on one or two inclusive criteria, absolute values or changes, missingness, drilldown and JSON export. |
| YEL-RISK-003 | VaR | VaR on historical return paths, as registered |
| YEL-RISK-004 | CVaR | CVaR on historical return paths, as registered |
| YEL-RISK-006 | Monte Carlo | Monte Carlo on historical return paths, as registered |
| YEL-RISK-007 | Sharpe | Sharpe on historical return paths, as registered |
| YEL-RISK-008 | Sortino | Sortino on historical return paths, as registered |
| YEL-RISK-009 | Drawdown | Drawdown on historical return paths, as registered |
| YEL-UI-002 | Universal command bar | Universal command bar for registered website functions, issuer, published-resource and disclosure lookups |
| YEL-UI-003 | Keyboard shortcuts | Keyboard shortcuts for the documented web terminal and classic transition |
| YEL-UI-005 | Linked ticker context | Linked ticker context within a report and between same-origin windows on one snapshot |
| YEL-UI-017 | Help and command directory | Documented web commands, help, guide links and directory for registered conditional targets |
| YEL-UI-023 | Function favorites and pins | YEL-UI-023 function and issuer pins with browser persistence per registry |
| YEL-UI-024 | Navigation and entity history | Per-browser navigation and recent issuer history with unsaved model retention |
| YEL-MACRO-066 | Job Openings and Labor Turnover Monitor | Job Openings and Labor Turnover Survey monitor. US levels, rates and reported revisions for openings, hires, separations, quits, layoffs and other separations, with regional and industry comparisons. |

The [earlier review](DEC27_RUNBOOK.md) had 26 independent acceptances on `7ef071d67aa97459281080a337f318a3f8e96c2a` after strict review. Current decisions require fresh behavior checks. Names, code references, historical approvals and passing mapped suites do not transfer acceptance.

## Integration and checks

The [commit comparison](DEC29_COMMITS.csv) traces all 32 later commits. The first eight are the original #332 review head through `95c128ead606b99968c5885f3111780fabb7f5bc`. Another 23 replayed commits match their original affected files at each step. The final asset repair follows the joint reference `886d766fc197076ceba6b59bb9ecd819f188598f`. The [earlier assignments](DEC27_INTEGRATION.csv) describe the baseline only. See [PR history](DEC27_PR_HISTORY.csv) for the state at the audit. No change to pending worker claims, reviewer requirements or owner authority.

| Check | Result |
|---|---|
| Package build | passed |
| Installed wheel RECORD and assets | passed (2 unittest cases) |
| Registry | passed |
| SEC filing links | passed |
| Agency contracts | passed |
| Audit tests | passed (73 unittest cases) |
| JavaScript files | passed (323 JS files) |
| Python modules outside browser and change groups | passed (925 unittest cases) |
| Selected accounting, custody, source and simulation modules | passed (169 unittest cases) |
| Archival SEC browser comparison | passed |
| Altered SEC receipt controls | passed |
| model ticker lookup | passed |
| dcf input consistency | passed |
| issuer disclosures | passed |
| index price studies | passed |
| wdi observation limits | passed |
| financials | passed |

The [invocation ledger](DEC29_CHECKS.csv) includes 311 attempts on the earlier revision and 289 on the current review revision, separated by Candidate SHA. Browser-based unittest modules have 90/90 recorded results in the separate module group. Last nonzero exits on this SHA include test_filing_layout, browser_openfigi_review, browser_evidence_lab, browser_filed_comparison, browser_legacy_packet_pairing, browser_packet_vintages. No completion claim for suites without a result. Preserve initial failures in the invocation history and review any later rechecks. The installed-package test uses isolated Python and checks RECORD sizes and SHA-256 values outside the source checkout.

The Python discovery groups have 1190 cases in successful invocations. Separate browser scripts have 195 successful entries out of 221 distinct entry points, 5 unresolved nonzero exits and 21 with no result. Three helper files run through their parents. The standalone unittest invocation of test_filing_layout returned 5 with zero discovered tests. Its actual parent browser_terminal is passed. The venue export check requires the December 25 report. Its initial run used December 26 and failed the hard-coded date assertion. The rerun against the specified edition passed. Timeouts on the command desktop suite and the issuer disclosure suite remain in the log even if subsequent attempts pass.

### Reopened valuation review

Two provisional decisions from [the first checkpoint](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/d66705d5e2204de755b125b1b8a5f8b1d6939041/docs/release/DEC29_RUNBOOK.md) are withdrawn. On YEL-DEALS-001 and YEL-DEALS-012 the 24,224 independent DCF comparisons matched analyst projections, but the untouched model could use a conversion from historical free cash flow with no verified fiscal starts. On MSFT the initial sensitivity center persisted even after changing the payment duration. A separate review branch has no effect on these decisions. Check the corrected Overview, historical statements, interim values, assumption labels, workbook and forecast before counting either feature.

### Critical controls and source replay

* The registry has 35 P0, 186 P1, 299 P2 and eight P3 entries. Of the 35 P0 checks, 13 have standard gates, 12 require provider review, nine service access and one security review. The dated comparison maps 59 JS, 29 Python and 20 browser paths to critical controls. A mapped test cannot establish a whole feature.
* Historical listing replay preserved all five prior issuer names across ten renamed symbols at earlier public, known and valid cutoffs. A separate controlled ticker reassignment retained the former CIK at the earlier cutoff and withheld the ambiguous later mapping. These checks cannot establish global coverage.
* Two dated runs of `python -m scripts.audits.annual_cash_replay` against the Dec 25 and 26 publications returned exit 1. Both have the same source snapshot. On each, 15,744 of 22,391 periods require fresh inputs across 2,994 issuers. Missing duration proof accounts for 15,333 periods, differing filings for 406 and negative payments for five. Of the latest exported rows, 2,958 need review, including 1,514 operating model rows. Do not add the two runs together.
* The expired GLEIF and NY Fed pilots denied reservations at the UTC boundary, and the OpenFIGI pilot stayed disabled. A local contention control reserved seven of 32 requests, refused timezone-based resets and recovered at the next UTC day. Deployed account-wide byte and storage limits are unverified.
* The seven-width historical browser checks passed the issuer switch and 29-column export comparisons. MSFT displayed 7,426,194,552 common shares observed October 22, 2026, filed October 28 for the September 30 quarter with [its own filing index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm). All 17 filing-link tests passed. Separate in-memory missing, same-day and wrong-issuer controls passed. The archive was replayed locally without replacing its main-branch metadata.
* Risk calculations were reviewed independently of layout. Worker 09 retains the Risk date control. Its 90 px box hides the year at standard scale, against 120 px intrinsic on desktop and 117 px on narrow screens. Verify the loss table width and Macro publication-date visibility before visual sign-off.

* The independent H.10 and BLS reviews verified five studies and JOLTS on the historical replay at seven widths. That evidence includes 17,640 study cells and 490 beta rows. The moving average extension still lacks historical OHLCV, and six US rate dates cannot establish international rate and revision coverage.
* Worker 02 retains the Quant correction for YEL-QUANT-019/021. The independent replay reproduced 88,291 historical components. With the peer counts deliberately below five, the reader and export retained ACFN Growth 78.46 and DIS Quantitative 55.17. Both decisions remain open. [Details](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8169564477).

### Earlier failures and corrections

* On `886d766f` the package discovery test failed to find valuation.js in the report code. The final patch uses the same literal asset path form as the other scripts. Both isolated installed-wheel checks passed on `1a6d05e79e2e`. The separately rendered historical HTML digests match at `5d5d1c6300b332838a2261087e69df58e28963d2c84b2a9051996ca8958f7cc1`. Earlier regression work was superseded by the new build.
* A release parity check on `bba72346` correctly rejected the main publication's manifest paired with the comparison shell. The historical input remains explicitly dated. A production parity test requires a genuine new manifest and input build. No archived build ID was rewritten to satisfy a check.
* The combined changes address malformed WDI observations, index points versus USD, daily ATR cutoffs, model revenue consistency, XLSX rate precision, exact ticker selection and narrow Journal controls. Controlled failure tests do not imply the real publication contained altered rows. Any remaining evidence gaps stay with the listed owner.

## Sources and gates

* [Registry of 224 sources](DEC27_SOURCE_EVIDENCE.csv), [654 extension rows](DEC27_EXTENSIONS.csv), [historical escalation map](DEC27_BLOCKERS.csv). The source registry and approved map inputs have no changes between the two review commits. Historical operational findings and extension decisions refer to their own dates and SHA. The three registered endpoint reviews have expired. Keep provider reviews and operational entitlement checks distinct. Owner and provider custodians must supply valid field-level display and reuse evidence before opening restricted data.
* Earlier SEC site package dated December 26, 2026, snapshot `ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74`. The retained historical package has 4,464 issuers, 5,804 ticker associations, 4,334 share indexes and 5,803 quarterly rows. Latest filing coverage through December 23, market prices null and news unavailable. The WDI December 16 edition has 19,719 numerical observations and 1,881 missing cells across 216 economies and territories. SEC Companyfacts bulk input and the expiring site archive are absent from current repository artifacts. No remaining account quota can be inferred from the two small artifacts listed. Obtain fresh, authorized input with the original workflow only after capacity, trigger and release guards are confirmed.
* The [provider check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/52403908078) is historical evidence on main. EIA and WTO direct access still need successful dated response checks. Keep permitted fallback series distinct from direct integration. Respect rate limits, rights and account-wide budgets. Global price, news, company, transport and other licensed coverage is incomplete. Full private continuity needs an authorized second identity, device and conflict/revocation tests. Keep the original-document proxy closed.
* Worker 04 owns corrections to the paper ledger for YEL-RISK-001/015/021. Test insufficient cash, inventory, numerical range and stale marks. Resolve remaining Worker 01/10 implementation differences and inspect pending role branches with #132 before reuse. No production access change or new agreement is implied.

### Independent challenge and separate implementation branches

These branches have not been staged or promoted. Their results do not change the acceptance count above.

| Focus | Exact commit | Scoped tests | All JavaScript files | Browser or publisher |
|---|---|---|---|---|
| YEL-DEALS-001/012 and YEL-TERMINAL-020 | [Cash assumptions](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/d7bc321d2e3828cfbceaacd517a14b082936c2d4) `d7bc321d2e3828cfbceaacd517a14b082936c2d4` | passed (36) | nonzero exit 1 (295) | passed |
| Annual forms on the same three plus YEL-TERMINAL-014/015/016/018/019/021/023/024/025/030/031 | [Filing form checks](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/abdffddaa0baa769418719a659694ad91b233e7e) `abdffddaa0baa769418719a659694ad91b233e7e` | passed (46) | nonzero exit 1 (296) | passed |
| YEL-TERMINAL-017/020 and YEL-DEALS-001/012 | [Standalone cash disclosures](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/a59a990a4543f18e0e9c5dd44abf05569599e34e) `a59a990a4543f18e0e9c5dd44abf05569599e34e` | passed (56) | passed (324) | passed |
| Same IDs with malformed filing protections | [Standalone annual line](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/529e500012d9432dadb5898f4a1a756bd4122b72) `529e500012d9432dadb5898f4a1a756bd4122b72` | passed (57) | passed (324) | passed |
| YEL-TERMINAL-058 | [Debt label guard](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/7ca187c70ec3c42fbf40eece787625f959e07d84) `7ca187c70ec3c42fbf40eece787625f959e07d84` | passed (57) | passed (324) | passed (3) |

* On the comparison SHA all ten archived capitalization observations reconciled, including eight changes in enterprise value. The altered Realty Income payload incorrectly marked four gross debt components as net and still showed a separate cash deduction. The reviewer reproduced the issue for seven receipts. The corrected branch tests net label changes on all ten rows and altered browser reports. On `7ca187c7` the unchanged independent reader challenge passed 10/10. There were 70 clean receipt views across all seven widths and both mutated issuer packets were rejected. The existing historical shell lacks the bridge panel, so the original feature decision stays open.
* Standalone cash correction on `529e500012d9432dadb5898f4a1a756bd4122b72` · installed wheel passed (2), audits passed (73), general Python passed (925), selected Python nonzero exit 1 (169), SEC passed (17). The independent controls covered 17 adverse standalone cases, prior-year checks and 12 workbook comparisons. One of the 169 selected tests hit the 5-second wait in the Brain new-tab check. A separate rerun of that test is passed (1). These do not resolve the shared statement handling below.
* Four existing tests of cash-only disclosures exposed a regression on the intermediate model branch. The follow-up separates non-model cash disclosures from historical defaults. The subsequent review revealed a malformed standalone annual line. The latest correction passed 17 independent isolated challenges, 12 workbook checks, three earlier-year scenarios and 21 focused regression tests. Legacy statements without dates cannot justify forecast inputs.
* The initial `52871a6e` correction withheld the cash default but still exposed mismatched KPI amounts. `b703dba9` aligned current-year cash, leaving an older-year mismatch. Rechecked the corrected formulas and analyst labels using 12 independently examined workbooks and three prior-period controls on `d7bc321d`.
* The second branch includes the first. Four positive controls and 22 injected conflicts passed at the whole-packet annual model step on `abdffdda`. The full application challenge still **failed**. All 22 conflicts remained in the shared historical response, six reached the issuer panel and ten reached diagnostics. See [Worker 02 handoff](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8169169145). The adversarial observations are test mutations only.
* Repository artifact inventory on Dec 29 showed two source-check entries totaling 2,825 bytes, with no SEC build input or release archive. Storage headroom is unconfirmed. Use a valid, authorized main build within its 24-hour retention period, and keep the scheduled publication path separate. No Actions dispatch or quota changes for these checks.

### Brain issuer reports and full workbooks

YEL-CORE-014, YEL-UI-014, YEL-BRAIN-019 · [review the isolated diff](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/7ca187c70ec3c42fbf40eece787625f959e07d84...16f3a1beab7b0753e479d6b28749828f2071f860) · [reservation](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8169478709). No automatic acceptance or production promotion.

On the frozen comparison, 22 of 4,464 unpadded issuer IDs opened the wrong first match. Entering 8504 selected BHF ahead of UAVS. Exact CIK matches now take priority, ambiguous listings require selection, and a pending search suppresses the former issuer's reports. The full workbook adds dated share receipts and filing events alongside the existing annual-only workbook.

| Commit | Application change | Independent receipt challenges passed | Targeted Node | Browser fixture | December 26 archive |
|---|---|---:|---|---|---|
| `406a20f9c717ca469def599b9dace072ebb0bc1e` | Exact search and initial receipt checks | 326/409 | passed (27) | passed | nonzero exit 1 |
| `8177c50d561f1b455899553664ca0c1998678222` | Reconcile annual history and summary, share fallback and identity | 409/409 | passed (29) | passed | passed |
| `166375cd5ece970655317ed17c4e28f8cc01b001` | Clear old export links through delayed updates | 409/409 | passed (29) | nonzero exit 1 | pending |
| `16f3a1beab7b0753e479d6b28749828f2071f860` | Exercise the actual Terminal and Brain routes | 409/409 | passed (29) | passed | passed |

* The original archive check hit 60 seconds at 95% loaded under contention. Reuse one page for seven widths per clean or altered edition in the new harness. The first redraw test tried to invoke a module-internal function directly. That test failed before any redraw assertion. The correction drives the actual public routes. Existing tests and their timeouts are unchanged.
* On `16f3a1beab7b0753e479d6b28749828f2071f860`, [independent identifier checks](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8169700091) passed 8,928 short and padded CIK queries, 11,608 selections, 714 ambiguous listing groups and 73 delayed updates and CSV controls. These tests cover published issuer identities only.
* On `16f3a1beab7b0753e479d6b28749828f2071f860`, independent controls verified 19 amounts against retained MSFT and NVDA tables. The search controls kept both article and CSV cleared after a delayed redraw. A same-issuer check with a missing share URL omits the link. Historical data is not evidence of new production coverage.
* Separate full JS traversal passed (325), installed package passed (2), audits passed (73), Python groups passed (925) and passed (169). Existing report and PDF browser checks, local passed, historical passed.

* On this branch only, YEL-BRAIN-019 passed independent review of the deterministic public report. The review reconciled 67,222 rows from 5,804 listings and 4,464 issuers. In Chromium it checked seven widths and 63 downloads, 322 CSV rows, 322 full workbook rows and 203 annual rows including original-source and privacy controls. An initial formatting assertion expected a trailing decimal from an integer-valued JSON float. The recheck verified numeric equality and grouped integer display separately. Narrow tables require horizontal scrolling. This report does not provide hosted AI inference.

### Valuation and provider follow-ups

* YEL-DEALS-001 and YEL-TERMINAL-014/015/016. The foreign-issuer control in browser_openfigi_review correctly withheld conflicting history on the comparison but the summary notice masked the load diagnostic. The original script therefore failed. [Correction](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/7717a397e33a034d6b358050832894ae36225eda) `7717a397e33a034d6b358050832894ae36225eda` retains both warnings in view and workbook. On `25baf633bbf0ea8814e7a6f81c4374d7e7dc0104` the additional test restored the history before checking the withheld scenario. The final test first verifies the original denial, then checks recovery. DCF passed, filed comparisons and instrument review passed, focused Node passed (57), SEC passed (17), workbook passed (1).
* YEL-CORE-011/017 and YEL-UI-027. [Provider correction](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/33f82aa4554f4331c35816a4f7c0cc40c07bcbb2) `33f82aa4554f4331c35816a4f7c0cc40c07bcbb2` contains all preceding serial corrections. The comparison failed three interrupted HTTP error reads. Independent checks confirmed ten status controls and twelve compound cases, including 403, 429 and 503, with no loss of unrelated simulated BLS results, private response text exposure or invented key verdict. Thirty-eight unconfigured sources made zero calls. This verifies error handling only.
* On `33f82aa4554f4331c35816a4f7c0cc40c07bcbb2`, audit group passed (75), selected source checks passed (25), agency passed, focused models passed (57), issuer receipts passed (29), SEC passed (17), workbook passed (1), DCF passed, filed comparisons passed. Counts overlap and are not additive. No general acceptance transfer.
* YEL-CORE-018 remains open. Independent SQLite trials admitted 3/16, 1/7 and 2/8 attempts across initial, midnight and rolling-window tests. Neither cross-instance D1 enforcement nor shared workflow budgets were verified.

### Financial history review after the freeze

[audit/dec29-model-history-owner](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/02e5074bd2f1ef737db43aa8cad2e3ee49149d90) is a separate integrated engineering head. Chain through `33f82aa4554f4331c35816a4f7c0cc40c07bcbb2` → `2aaa6ecee67d13c4eebbeaa380bc0600457cdcf8` → `02e5074bd2f1ef737db43aa8cad2e3ee49149d90`. No delivery, staging or review credit transfers.

* YEL-DEALS-001 and YEL-TERMINAL-014/015/016/020. The first revision rejected empty and conflicting packets. A 4,464-issuer replay on that revision preserved 22,391 annual periods and 378 legitimate empty histories, with exact workbook recovery after 28 retries. An independent swap of an older foreign filing having the same period end still passed. The browser check also failed an inline wait under CSP. The second revision uses a visible readiness selector, requires modern year and receipt CIKs, and shows a count of legacy years without a matching accession and filing date linked to the summary. Such years are omitted from Models. Forecast output is withheld and retry remains available. A shared submission agent prefix is never proof of ownership.
* On `02e5074bd2f1ef737db43aa8cad2e3ee49149d90` the ownership suite passed (14), browser DCF cases passed, comparison passed, tearsheet fixture passed, archived tearsheet passed, decision fixture passed, archived decision passed.
* Same revision · source passed (25), audits passed (75), SEC passed (17), model regressions passed (57), receipt regressions passed (29), XLSX passed (1), isolated assets passed (2), Python passed (925), selected Python nonzero exit 1 (169), JavaScript files passed (326).
* A real SEC rebuild with period starts and field-level evidence is still needed. Older red checks and prior successful checks belong to their respective revisions. No live acquisition, new independent acceptance or production claim follows from these developer checks.

### Field-level correction

An independent reviewer could still insert another issuer’s historical revenue into an otherwise genuine year on `02e5074bd2f1ef737db43aa8cad2e3ee49149d90`. Unsupported units or unknown fields could link whole years. On `0692680f4d237e43768d908af57e106bf58e4ef0` legacy Models uses only supported, comparable filing accession and day pairs from an independently matched summary for the same issuer. It cross-checks latest amounts and tags, keeps unrelated valid fields, counts withheld fields and periods, and retains retry. The modern publisher path retains the per-year and per-line issuer requirements. This does not independently verify every filing or reconstruct missing historical receipts. See [coordination](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8170035162).

* Developer checks on this later head · ownership passed (18), DCF browser passed, comparison passed, archive passed, fault injection passed, SEC passed (17), models passed (57), receipts passed (29), spreadsheet passed (1), publisher passed (25), audits passed (75), installed assets passed (2), Python passed (925), selected Python nonzero exit 1 (169), JavaScript files passed (326).
* All 18 model ownership cases passed and an independent issuer replay stopped seven substitutions including a foreign revenue receipt in an otherwise valid year. For the December 26 MSFT history, 57 of 136 observations and three of six periods had summary corroboration. An inconsistent publication date revealed a warning problem. Upstream filtering dropped some evidence before the omitted-field calculation. In that control the workbook said 79 omitted when 136 were omitted. The displayed amounts came from the embedded summary. This was an open failure on that revision. The subsequent result is recorded below. The intermediate `2aaa6ecee67d13c4eebbeaa380bc0600457cdcf8` run also recorded a timeout in the Brain browser test among 169 cases. Standalone replay on the same revision passed (1).
* Scope is Models only. Shared readers require separate owner review. Do not release historical coverage reductions without resolving the missing issuer and period evidence. No new live source input was acquired.

### Latest combined review · a954d5f5d2827c88289480454ee4ea43faf9a38d

* The review branch includes 19 serial commits after the original test cut. The previous SHA was `774472ea603619983fc2feb654ec959262cf8fd3` on `audit/dec29-model-omissions`. That revision corrected missing line counts before filtering, invalid and future fiscal headers, summary-only cross-issuer citations, incompatible summary units, wrapper identity and disclosure of fallback after all periods are excluded. All 23 ownership controls passed. Independent replay checked 197 workbook outputs, 49 exact recovery pairs, 686 MSFT comparisons, 62 AEBI receipts and 25 numerical AEBI scenarios. This verifies selected amounts, not the entire contract.
* Archived source continuity is a release blocker. The Dec 26 archive contains 4,464 issuer histories including 378 legitimate empty histories. The `0692680f4d237e43768d908af57e106bf58e4ef0` replay matched 175,172 of 408,511 historical observations to dated filing pairs from a summary of the selected issuer. 233,339 were omitted. Of 22,391 periods, 12,992 remained, including 5,602 partial periods. No current period was lost. BALY, DIN and DTCX lost a prior period. A total of 3,782 issuer histories and 4,512 listing rows had reduced coverage. This withholds historical-input DCF for 1,390 previously revenue-eligible operating issuers. Rebuilding with authorized, issuer-bound annual source receipts and dates is necessary before release. The fallback revision matched the same coverage on all 4,464 histories and repaired the real CHE omission count from 68 to 73. Altering an older amount without changing its original legacy accession, date and tag can still evade the ownership filter. Out-of-schema header properties are not independent source evidence.
* YEL-MACRO-001/002/003/015 · Python previously accepted unsafe population counts, including 2^53. Enforce the browser integer limit on acquisition and recovery and inspect the CSV token before binary rounding. Monetary amounts retain their own domain. Pre-fix controls failed in eight subcases. No new provider call or cache publication.
* On the **exact combined SHA**, registry passed, source tests passed (25), audits passed (77), filing links passed (17), ownership passed (23), model tests passed (57), receipt tests passed (29), workbook passed (1), Python WDI passed (13), JS WDI passed (7), agency passed. Some targeted tests also run in larger groups.
* Packaging passed, isolated asset verification passed (2), Python unit suite passed (925), selected additional Python passed (169), JS files passed (326). Archived data assembly passed, seven-width scan and issuer replay passed, corrupted-input controls passed, DCF passed, comparison passed. These are not production runs. Full browser acceptance remains open.
* Same-head independent proof files and the SHA-256 digest of each are recorded per ID. The original 528 rows and older acceptance columns are unchanged in meaning. Historical decisions on `0692680f4d237e43768d908af57e106bf58e4ef0` remain separate in [the earlier record](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/abe2a3e7a7d5ac1dd787f3d05e7713febd2161b0/docs/release/DEC29_FEATURE_EVIDENCE.csv).

### Exact-head controls and later changes

The [WDI population review](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/333) targets the preceding engineering head. Its two changed files do not represent the entire integrated delta. [Source-check isolation](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/335) separately reviews the earlier provider change. These are draft reviews. No dispatch or deployment has been requested.

* On `a954d5f5d2827c88289480454ee4ea43faf9a38d` independent Models replay matched all 4,464 distinct issuer histories using the issuer index. All 3,782 affected issuers remain subject to the coverage issue above. Across 197 workbooks and 49 retries there were no foreign citations. Independent source checks compared 65 disclosed numbers from MSFT, NVDA and VIRC. Two incompatible NVIDIA capital-expenditure cells were withheld. Partial coverage still blocks YEL-TERMINAL-014/015/016 and YEL-DEALS-001.
* YEL-MACRO-001/002/003/015 and YEL-CORE-010. The original JSON decoder can round malformed population tokens before validation. [Follow-up #334](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/334) at `28f042ae2a9ae3dd942ab4450f2acdfb1f585e00` retains decimal precision. WDI Python passed (15), JS passed (7), audits passed (79), source passed (25). Independent controls passed 33/33 over three paths. Offline recovery matched 26,600 cells, 24,027 nonempty, across 10 series including aggregate geographies. Retained December 16 data SHA-256 `19bd55b710b1e9d08c997ddaaceb44bd675932e69ac7dc90ca45c0fb73871a83`. This review does not establish direct WTO or EIA service access.
* YEL-DEALS-013. The freeze showed negative zero at break-even and called small positive recoveries a total loss. On later `875d57a9a0580823174c18d27bead9c4bc0be6e6` the numerical fix exposed an LBO column error. A five-width rerun on [audit/dec29-sponsor-irr](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/ac2ca494b3e9b4e558db7423cdee6cd8de607b68) `ac2ca494b3e9b4e558db7423cdee6cd8de607b68` passed. Three JS files passed (3). Independent checks repriced 55 conventional schedules, ten invalid schedules, 21 buyout exits and four invalid buyouts. Explicitly distinguish positive recovery very near total loss from no recovery. Small positive LBO amounts can still round to zero at money display precision. This branch includes the raw-JSON follow-up. No credit for these later fixes in the current review.
* Old result retained · on `02e5074bd2f1ef737db43aa8cad2e3ee49149d90` an earlier 169-test run had two browser timeouts. The latest combined test results above are separate. Earlier failures and narrower passes are preserved in revision-specific records.

## Engineering artifacts and release operations

* `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `e49480a01ea78fe880693e6028de94fee2745dccc99aea068aa68f4c1ecd7397`
* `yelsky-source-1a6d05e79e2e47a4e7a9185ddac5793e3adf8b9f.tar.gz` · SHA-256 `266c2f795ce8b3edece48d7b2527255bb52cc506ce3bd14312f6143ad2fe8f50`

Separate correction builds, excluded from acceptance

* 529e500012d9 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `c13760cf25616a7483bae93bd87c776f91081e91c588cb7db887d2a2d4701ace`
* 529e500012d9 · `yelsky-source-529e500012d9432dadb5898f4a1a756bd4122b72.tar.gz` · SHA-256 `051001e5ff1f37261882154aca3d380df4c744b07a5b7c6f9dd11cb5ff22d4d5`
* 7ca187c70ec3 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `005dbf0811cb2d62b23e6f0cee3eb390285e713b8c72eb05cb1af3410dcf3c9a`
* 7ca187c70ec3 · `yelsky-source-7ca187c70ec3c42fbf40eece787625f959e07d84.tar.gz` · SHA-256 `09c4bc41b9b48a62c8728d4d508c8f812a75a22beb95186d979425152fb210a1`
* 16f3a1beab7b · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `0087f4d18701e880c8808ee5a7cbce0c90a5859e2465ce2cf9e92acbe5e7b39e`
* 16f3a1beab7b · `yelsky-source-16f3a1beab7b0753e479d6b28749828f2071f860.tar.gz` · SHA-256 `250b2be12ebf6f47fb8923a0710d6b2b148d7ec2fb1fbb9c17aa6dc8fd6e94e0`
* 2aaa6ecee67d · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `59932e521deb0165b54d0d70c9d5ad7ea5f0fa1aed144e6f5bca9885999bf7c9`
* 2aaa6ecee67d · `yelsky-source-2aaa6ecee67d13c4eebbeaa380bc0600457cdcf8.tar.gz` · SHA-256 `33daa96aa9caeadc3f11980a41289772e048cd62d7a30abfd3b268cfdf158e82`
* 02e5074bd2f1 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `65f17c3efff698d9aa43bbc7d92e046d5944b40f97058491a647534e62172850`
* 02e5074bd2f1 · `yelsky-source-02e5074bd2f1ef737db43aa8cad2e3ee49149d90.tar.gz` · SHA-256 `9bc8c19f2f6bbb2631e4cae116a0aeab98d2b91ad443527f6beed812c77f2b46`
* 0692680f4d23 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `12661fe2d2c8d732ae37f5b7272cffbdd08a1a19babc7a7f3a3a31dc02e26166`
* 0692680f4d23 · `yelsky-source-0692680f4d237e43768d908af57e106bf58e4ef0.tar.gz` · SHA-256 `b0347badb540989b14b49feb53c6cacc64e2c879abc453553a09aebb1c2b8008`
* 774472ea6036 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `d7b620e7ab6eab270dd2e4a3cc762e3a70a5164b7fcacdef07d2e7c033374fa9`
* 774472ea6036 · `yelsky-source-774472ea603619983fc2feb654ec959262cf8fd3.tar.gz` · SHA-256 `fd5d9b47d7566912578f2b3d9ec4587fa59536e9076f3fc1a4c367a4844eb173`
* a954d5f5d282 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `d3efb1b67a5ca3ab9f8363a85ada71c4ae2c9f66cbb74dc15e5177fa055b785f`
* a954d5f5d282 · `yelsky-source-a954d5f5d2827c88289480454ee4ea43faf9a38d.tar.gz` · SHA-256 `340f0386d4e63925c8700412df629837bc9f60457473a6cd0a6af01bc30d2061`

These artifacts are source or Python engineering outputs. No deployable site package with approved new data has been issued. [Release and rollback procedure](DEC27_RUNBOOK.md#controlled-release-and-rollback) remains applicable. The [historical deployment log](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51970554856) records Worker version `e1f3bf29-3045-40a3-b6a4-c21b5b73c966` on December 26. Recapture live identity and binding state before identifying the actual rollback target. Confirm the exact candidate and get explicit owner authorization before staging, merging or deploying. Rehearse source cutoffs, browser and account isolation, asset hashes and rollback on that same approved artifact. Verify the [original Worker](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/) and monitor the next authorized refresh.
