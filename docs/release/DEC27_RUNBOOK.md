# Management release record · December 27 candidate

**NOT RELEASE READY** · Evidence recorded 2026-12-28 00:07 UTC.

Of 528 registered requirements, 23 have independent acceptance on `7ef071d67aa97459281080a337f318a3f8e96c2a`. The remaining 505 need acceptance, including 35 P0, 169 P1, 293 P2 and 8 P3. None has production verification on this revision. No owner release decision, stage or promotion is recorded.

## What was checked

The [feature evidence](DEC27_FEATURE_EVIDENCE.csv) covers each permanent ID once, with 167 rows containing independent findings or acceptance and 361 carrying mapped evidence only. A mapped test can touch shared code without exercising a particular requirement. The registry totals are 35 P0, 186 P1, 299 P2 and 8 P3. Acceptance from any earlier revision stays historical.

| Independent acceptance | Feature | Scope on this revision |
|---|---|---|
| YEL-TERMINAL-018 | Revenue and growth | Reported annual revenue and growth on eligible issuer filings |
| YEL-TERMINAL-019 | Margins | Gross and operating margins, changes and financial receipt controls |
| YEL-TERMINAL-021 | Capital expenditure | Reported PP&E expenditure, comparison periods and exclusions |
| YEL-TERMINAL-023 | Leverage | Reported year-end leverage on long-term debt, current and noncurrent portions, and same-filing book equity |
| YEL-TERMINAL-024 | Liquidity | Annual liquidity and source-linked current ratio |
| YEL-TERMINAL-025 | Working capital | Annual working capital and signed deficits |
| YEL-TERMINAL-030 | DuPont analysis | Three-factor DuPont and change attribution on dated reported statements |
| YEL-TERMINAL-031 | Earnings quality | Reported earnings quality, cash conversion, accruals and complete-input diagnostic controls |
| YEL-TERMINAL-037 | Moving averages | Moving averages and B5-009 study calculations |
| YEL-TERMINAL-038 | RSI | Wilder RSI |
| YEL-TERMINAL-039 | MACD | MACD |
| YEL-TERMINAL-040 | Bollinger bands | Bollinger bands |
| YEL-TERMINAL-041 | ATR | Wilder average true range |
| YEL-TERMINAL-042 | Beta | Matched daily beta |
| YEL-TERMINAL-043 | Volatility | Historical volatility |
| YEL-RISK-003 | VaR | Historical VaR on the historical daily return paths, as registered |
| YEL-RISK-004 | CVaR | Historical CVaR on the historical daily return paths, as registered |
| YEL-RISK-006 | Monte Carlo | Seeded Monte Carlo on the historical daily return paths, as registered |
| YEL-RISK-007 | Sharpe | Sharpe on the historical daily return paths, as registered |
| YEL-RISK-008 | Sortino | Sortino on the historical daily return paths, as registered |
| YEL-RISK-009 | Drawdown | Maximum drawdown on the historical daily return paths, as registered |
| YEL-UI-005 | Linked ticker context | Linked and independent ticker context in local and opted-in same-origin browser windows |
| YEL-UI-023 | Function favorites and pins | Function and issuer pins in one browser |

* [Blockers and next actions](DEC27_BLOCKERS.csv) retain all 528 rows including release checks for independently verified scopes. Among unaccepted rows the recorded gates are 2 deferred access, 243 provider review, 30 security review, 20 service access, 195 standard, 15 visual review. A route identifies a responsible custodian. It does not imply that all other work has stopped.
* [Extensions](DEC27_EXTENSIONS.csv) reconciles 654 approved map rows, 669 primary links and 505 permanent IDs. Source-specific extensions retain their separate conditions. [Sources](DEC27_SOURCE_EVIDENCE.csv) includes all 224 registry records and declared rights. Credential presence and registration confer no automatic distribution or export permission.
* [PR history](DEC27_PR_HISTORY.csv) includes 292 merged, 10 closed without merge and 29 open through #332 at the audit. It includes the earlier #329 head to avoid self-reference. The open heads have no formal GitHub reviews at audit. Independent test records are separate. The [integration record](DEC27_INTEGRATION.csv) traces 52 incorporated assignments across 190 commits and 363 paths since `b8d634503bba52e69b8d22aa5a0c9b6fe5c2e0c4` on the combined #322 line. #322 itself is at `e9a55587c68808200bd648db6b0b81179ba0e759`. Both are ancestors. #323 and #329 are documentation branches.
* [Completed command results](DEC27_CHECKS.csv) show 16 zero exits in 17 invocations. Nonzero results include `gscpi_after_expiry` (exit 1). Python discovery is incomplete in this snapshot. The full standalone browser set remains unverified until every applicable script and its adverse cases have finished. Do not use this checkpoint as a CI or release pass.

## Snapshot and behavioral evidence

The [combined comparison](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/7ef071d67aa97459281080a337f318a3f8e96c2a) includes the new application shell. The archived data retained its original revision and disclosure metadata. The reconstructed historical shell was byte-identical before replacement for loopback checks. No such comparison represents a stage, deployment or new SEC acquisition.

* The [scheduled SEC job](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51970554856) on Dec 26 recorded main `1404e8518814e44c7eace4f42d16ac24e991f2b6`, stage `4e4f4b3a-b4cf-4bda-b71a-98baa4472393` and original Worker `e1f3bf29-3045-40a3-b6a4-c21b5b73c966`. These historical logs identify the last observed release. Recheck the live version immediately before any rollback decision.
* Artifact 17920978998 has SHA-256 `6334f334ae799ee2141cc927f2194c3e902e012301dcc47ce668eca7c8e238c1` and scheduled expiry Dec 28 at 15:59:20 UTC. The Dec 26 snapshot is `ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74`. There are 4,464 issuers, 5,804 ticker associations, 4,334 share indexes and 5,803 quarterly indexes. Filings and annual evidence reach Dec 23. The archive has no daily market price feed and news is unavailable.
* The seven viewport archive suite exercised search, focus, history, pins, issuer changes, source links and 29-column scan comparisons. The Microsoft observation was 7,426,194,552 shares on October 22, 2026, filed October 28 for September 30. [SEC accession 0001193125-26-436133](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm). Preserve separate quarterly and share receipts. No original-document proxy was enabled.
* The historical WDI release dated Dec 16 has 19,719 numeric observations and 1,881 missing cells across 216 economies and territories. The Dec 27 [provider run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/52150734128) contains 34 series. Private diagnostics remain outside this ledger. EIA and WTO need direct service verification. FRED, Table 5.3 and WDI comparisons cannot supply that proof.
* The source tarball SHA-256 is `c5adb0c5095be45895cebce78c580aa9227b8745e40c2b3267768d98bb0a713c` and the Python wheel SHA-256 is `f1095fc635e517e38f4a3be28a36fe4a67d69eed49fce7c4ea27897407bcaa06`. Both are engineering artifacts. Neither contains a staging authorization.

## Findings outside the frozen comparison

* The disabled OpenFIGI pilot remains inactive. The GLEIF and NY Fed GSCPI endpoint reviews expired at 2026-12-28 00:00 UTC. Under the original candidate, two of five GSCPI tests failed on a fresh run after that boundary. The same four provider paths are present on [#332](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/332) at 95c128ead606b99968c5885f3111780fabb7f5bc. Reconcile its different issuer and private data changes with Workers 01 and 10. [0118b3f5](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/0118b3f5a16c109da1275fe189cc91d83ad36e83) passed 52 tests after expiry and 117 independent assertions. Both statuses now block use, without any permission changes. New acquisition still needs current documented review.
* [a4177147](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/a417714741818049b6afa675771f97f91bef4f57) handles matched supplied sessions and volume for B5-012. Independent QA retested 1,500 ranks, 17 controls, two decimal ties and four metadata conflicts. The local fixture passed all seven widths. An authorized comparable equity universe remains outstanding.
* [a8f38117](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/a8f381174de151bbf59ca9513cafd25adf273b25) passed 29 test cases. [0cf3b4e8](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/0cf3b4e8b5144cee31c2f0fb45a52b9abb0929f5) then added the missing edition root and additional ticker checks. All 31 tests and 11 independent controls passed. The December 26 replay returned the same counts. The original diagnostic returned exit 1 on both historical archives. Of 22,391 issuer periods, 406 used mixed receipts, five contained negative capital payments and 15,333 lack the required fiscal starts. The other 6,647 have no result. One latest raw CSV amount for SAH was unsupported even under the sign test. Rebuild from dated Companyfacts inputs. Never infer starts or overwrite the archive.
* Preserve the new #132 reservations for Workers 01–10. Check the five historical name lookups, the zero-prefix and zero-sequence accession cases, and the 22 unchanged-weight score differences on their reviewed corrections. Retest every integration together on a new SHA. Existing acceptance does not transfer.
* Repository artifact inventory at Dec 27 23:43 UTC showed three unexpired entries totaling 15,085,052 bytes. This does not establish account-level quota. No workflow dispatch, settings change, billed API, artifact deletion or new deployment was performed by this review.

## Controlled release and rollback

1. Freeze the exact integrated revision and data. Check unclaimed changes, branch ancestry, contracts, reviewed provider rights, raw checksums, available Actions and Cloudflare quotas and publication scope. Keep vault backups, secret values, personal files and raw inputs out of public outputs. Do not run any migration as part of a test. Wait for independent acceptance and an explicit owner decision before any integration to main. A new SHA after integration needs fresh checks.
2. In a clean checkout run the documented Python, JavaScript and browser suites using the repository workflow commands. Include registry validation, all audits, Python unittest discovery, scripts/check_javascript.py, the agency checks and actual Chromium. Cover 320, 390, 1280, 1440, 1920, 2560 and 3440 pixels. Record exact failures, timeouts and skips. Compare immutable input through normalized publication, UI, downloads and 29-column scan output. Keep private fixtures separate from real evidence.
3. The existing sec-issuers.yml schedule runs on main Tuesday through Saturday at 09:25 UTC, subject to runner delay. Its scheduled path can call both staging and promotion. Never simulate a schedule or trigger a duplicate. A manual authorized build alone generates sec-issuer-input. The custodian must check SEC identification, fair access, artifact existence, rights, snapshot, digest and origin. Do not use refresh-site.
4. After separate approval for the exact revision, use graphite-financials.yml on main with source_run from the verified main build. This step publishes to staging. Check the actual deployed identity, manifest and every asset digest and run the browser and privacy controls there. Confirm the verified-graphite-site artifact before its two-day retention ends. Keep production untouched until the owner has reviewed the exact SHA and staging results.
5. Record the current Worker version, deployment and bindings immediately before cutover. The historical version above is a comparison point only. The graphite-cutover.yml manual candidate input is the successful manual Graphite run ID on the exact main SHA. A blank input is a preflight. The job verifies the staged artifact before deploying with preserved variables. Require original routes, D1 and permitted bindings. Use only the release custodian. Never send credentials or raw data to a browser.
6. Verify [the original Worker](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/) directly. Match the deployed SHA, data date, snapshot, asset hash, source ages and coverage. Check the Microsoft accession 0001193125-26-436133, 7,426,194,552 shares on Oct 22, Sep 30 period, Oct 28 filing, prior cutoff, no quarter, missing URL and issuer change. Check charts, scan and exports, private endpoints, revocation and second-device isolation. Confirm the document proxy still refuses access. Recheck after the next scheduled refresh.
7. Stop on an authorization, accuracy, privacy or major workflow regression. Use the existing prepare, verify and rollback guards in scripts/graphite_cutover.py. Restore the captured previous version only if the failed version still belongs to this deployment. Do not overwrite a newer deployment. Recheck the manifest, bindings, private denial and financial smoke checks after restoration. Retain the run evidence and continue to hold any unverified features open.
