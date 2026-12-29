# YELSKY · December 29 engineering review

**NOT RELEASE READY** · 2026-12-29 01:12 UTC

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

## Newer integrated review branch

[`0692680f4d237e43768d908af57e106bf58e4ef0`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/0692680f4d237e43768d908af57e106bf58e4ef0) is a separate integrated build on `audit/dec29-model-history-owner`. It includes the post-freeze changes and the single-field correction. Filter the same ledger by **Follow-up decision** to reproduce its current numbers. Only exact-head independent results count. No merge, staging or release authorization.

| Review status on this later build | IDs |
|---|---:|
| Independent acceptance | 6 |
| Reviewed and withheld | 0 |
| No sealed decision | 522 |
| Still outstanding | 522 |
| Production verified | 0 |

Accepted IDs on this build · YEL-TERMINAL-038, YEL-TERMINAL-039, YEL-TERMINAL-040, YEL-TERMINAL-041, YEL-TERMINAL-042, YEL-TERMINAL-043.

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

The [invocation ledger](DEC29_CHECKS.csv) contains 183 completed attempts as of this record. Browser-based unittest modules have 90/90 recorded results in the separate module group. Last nonzero exits on this SHA include test_filing_layout, browser_openfigi_review. No completion claim for suites without a result. Preserve initial failures in the invocation history and review any later rechecks. The installed-package test uses isolated Python and checks RECORD sizes and SHA-256 values outside the source checkout.

The Python discovery groups have 1190 cases in successful invocations. Separate browser scripts have 71 successful entries out of 221 distinct entry points, 1 unresolved nonzero exits and 149 with no result. Three helper files run through their parents. The standalone unittest invocation of test_filing_layout returned 5 with zero discovered tests. Its actual parent browser_terminal is passed. The venue export check requires the December 25 report. Its initial run used December 26 and failed the hard-coded date assertion. The rerun against the specified edition passed. Timeouts on the command desktop suite and the issuer disclosure suite remain in the log even if subsequent attempts pass.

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
* Last observed SEC site package dated December 26, 2026, snapshot `ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74`. The retained historical package has 4,464 issuers, 5,804 ticker associations, 4,334 share indexes and 5,803 quarterly rows. Latest filing coverage through December 23, market prices null and news unavailable. The WDI December 16 edition has 19,719 numerical observations and 1,881 missing cells across 216 economies and territories. SEC Companyfacts bulk input and the expiring site archive are absent from current repository artifacts. No remaining account quota can be inferred from the two small artifacts listed. Obtain fresh, authorized input with the original workflow only after capacity, trigger and release guards are confirmed.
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
* Same revision · source passed (25), audits passed (75), SEC passed (17), model regressions passed (57), receipt regressions passed (29), XLSX passed (1), isolated assets passed (2), Python passed (925), selected Python pending, JavaScript files pending.
* A real SEC rebuild with period starts and field-level evidence is still needed. Older red checks and prior successful checks belong to their respective revisions. No live acquisition, new independent acceptance or production claim follows from these developer checks.

### Field-level correction

An independent reviewer could still insert another issuer’s historical revenue into an otherwise genuine year on `02e5074bd2f1ef737db43aa8cad2e3ee49149d90`. Unsupported units or unknown fields could link whole years. On `0692680f4d237e43768d908af57e106bf58e4ef0` legacy Models uses only supported, comparable filing accession and day pairs from an independently matched summary for the same issuer. It cross-checks latest amounts and tags, keeps unrelated valid fields, counts withheld fields and periods, and retains retry. The modern publisher path retains the per-year and per-line issuer requirements. This does not independently verify every filing or reconstruct missing historical receipts. See [coordination](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8170035162).

* Developer checks on this later head · ownership passed (18), DCF browser passed, comparison passed, archive pending, fault injection pending, SEC passed (17), models passed (57), receipts passed (29), spreadsheet passed (1), publisher passed (25), audits passed (75), installed assets passed (2), Python pending, selected Python pending, JavaScript files pending.
* All 18 model ownership cases passed and an independent issuer replay stopped seven substitutions including a foreign revenue receipt in an otherwise valid year. For the December 26 MSFT history, 57 of 136 observations and three of six periods had summary corroboration. An inconsistent publication date revealed a warning problem. Upstream filtering dropped some evidence before the omitted-field calculation. In that control the workbook said 79 omitted when 136 were omitted. The displayed amounts came from the embedded summary. This correction remains open. The intermediate `2aaa6ecee67d13c4eebbeaa380bc0600457cdcf8` run also recorded a timeout in the Brain browser test among 169 cases. Standalone replay on the same revision passed (1).
* Scope is Models only. Shared readers require separate owner review. Do not release historical coverage reductions without resolving the missing issuer and period evidence. No new live source input was acquired.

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

These artifacts are source or Python engineering outputs. No deployable site package with approved new data has been issued. [Release and rollback procedure](DEC27_RUNBOOK.md#controlled-release-and-rollback) remains applicable. The [historical deployment log](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51970554856) records Worker version `e1f3bf29-3045-40a3-b6a4-c21b5b73c966` on December 26. Recapture live identity and binding state before identifying the actual rollback target. Confirm the exact candidate and get explicit owner authorization before staging, merging or deploying. Rehearse source cutoffs, browser and account isolation, asset hashes and rollback on that same approved artifact. Verify the [original Worker](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/) and monitor the next authorized refresh.
