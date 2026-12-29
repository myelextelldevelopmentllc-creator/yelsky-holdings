# YELSKY · December 29 engineering review

**NOT RELEASE READY** · 2026-12-29 00:47 UTC

[Candidate](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/1a6d05e79e2e47a4e7a9185ddac5793e3adf8b9f) `1a6d05e79e2e47a4e7a9185ddac5793e3adf8b9f` has **19/528 independent acceptances**, 509 outstanding and **0/528 production verifications**. There is no release approval on this revision. Main at the audit was `1404e8518814e44c7eace4f42d16ac24e991f2b6`. No deployment was performed. No new billable action was requested.

The [528-row ledger](DEC29_FEATURE_EVIDENCE.csv) lists every ID exactly once with implementation mapping, dependencies and scope. Filter “Independent approval on this candidate” to No for the exact outstanding IDs. The original totals are 35 P0, 186 P1, 299 P2 and eight P3. Remaining counts are 35 P0, 176 P1, 290 P2 and 8 P3. Gate assignments for outstanding work are 2 Deferred access, 243 Provider review, 30 Security review, 20 Service access, 199 Standard, 15 Visual review. These indicate routing, not that all implementation work is complete.

| Department | P0 left | P1 left | P2 left | P3 left | Accepted |
|---|---:|---:|---:|---:|---:|
| AI and knowledge graph | 0 | 29 | 1 | 0 | 0 |
| Atlas and transport | 0 | 4 | 78 | 0 | 0 |
| Core platform | 20 | 2 | 0 | 0 | 0 |
| Corporate exposure | 1 | 25 | 9 | 0 | 0 |
| Digital assets | 0 | 0 | 0 | 8 | 0 |
| Equity intelligence | 3 | 3 | 36 | 0 | 0 |
| Global macro | 0 | 11 | 59 | 0 | 4 |
| Interface and Lab | 5 | 22 | 1 | 0 | 3 |
| News and alternative intelligence | 0 | 4 | 46 | 0 | 0 |
| Portfolio and risk | 0 | 0 | 19 | 0 | 6 |
| Quantitative research | 2 | 25 | 0 | 0 | 0 |
| Terminal and financial research | 0 | 48 | 11 | 0 | 6 |
| Valuation and deals | 4 | 3 | 30 | 0 | 0 |

## Independent acceptance on this revision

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
| YEL-UI-005 | Linked ticker context | Linked ticker context within a report and between same-origin windows on one snapshot |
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

The [invocation ledger](DEC29_CHECKS.csv) contains 121 completed attempts as of this record. Browser-based unittest modules have 90/90 recorded results in the separate module group. Last nonzero exits on this SHA include test_command_desktop, test_filing_layout, browser_venue_connections. No completion claim for suites without a result. Preserve initial failures in the invocation history and review any later rechecks. The installed-package test uses isolated Python and checks RECORD sizes and SHA-256 values outside the source checkout.

The Python discovery groups have 1189 cases in successful invocations. Separate browser scripts have 12 successful entries out of 221 distinct entry points, 1 unresolved nonzero exits and 208 with no result. Three helper files run through their parents. The standalone unittest invocation of test_filing_layout returned 5 with zero discovered tests. Its actual parent browser_terminal is pending. The venue export check requires the December 25 report. Its initial run used December 26 and failed the hard-coded date assertion. The status of the rerun against the specified edition is nonzero exit 1. Timeouts on the command desktop suite and the issuer disclosure suite remain in the log even if subsequent attempts pass.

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
* Standalone cash correction on `529e500012d9432dadb5898f4a1a756bd4122b72` · installed wheel passed (2), audits passed (73), general Python passed (925), selected Python nonzero exit 1 (169), SEC passed (17). The independent controls covered 17 adverse standalone cases, prior-year checks and 12 workbook comparisons. One of the 169 selected tests hit the 5-second wait in the Brain new-tab check. A separate rerun of that test is pending. These do not resolve the shared statement handling below.
* Four existing tests of cash-only disclosures exposed a regression on the intermediate model branch. The follow-up separates non-model cash disclosures from historical defaults. The subsequent review revealed a malformed standalone annual line. The latest correction passed 17 independent isolated challenges, 12 workbook checks, three earlier-year scenarios and 21 focused regression tests. Legacy statements without dates cannot justify forecast inputs.
* The initial `52871a6e` correction withheld the cash default but still exposed mismatched KPI amounts. `b703dba9` aligned current-year cash, leaving an older-year mismatch. Rechecked the corrected formulas and analyst labels using 12 independently examined workbooks and three prior-period controls on `d7bc321d`.
* The second branch includes the first. Four positive controls and 22 injected conflicts passed at the whole-packet annual model step on `abdffdda`. The full application challenge still **failed**. All 22 conflicts remained in the shared historical response, six reached the issuer panel and ten reached diagnostics. See [Worker 02 handoff](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-8169169145). The adversarial observations are test mutations only.
* Repository artifact inventory on Dec 29 showed two source-check entries totaling 2,825 bytes, with no SEC build input or release archive. Storage headroom is unconfirmed. Use a valid, authorized main build within its 24-hour retention period, and keep the scheduled publication path separate. No Actions dispatch or quota changes for these checks.

## Engineering artifacts and release operations

* `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `e49480a01ea78fe880693e6028de94fee2745dccc99aea068aa68f4c1ecd7397`
* `yelsky-source-1a6d05e79e2e47a4e7a9185ddac5793e3adf8b9f.tar.gz` · SHA-256 `266c2f795ce8b3edece48d7b2527255bb52cc506ce3bd14312f6143ad2fe8f50`

Separate correction builds, excluded from acceptance

* 529e500012d9 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `c13760cf25616a7483bae93bd87c776f91081e91c588cb7db887d2a2d4701ace`
* 529e500012d9 · `yelsky-source-529e500012d9432dadb5898f4a1a756bd4122b72.tar.gz` · SHA-256 `051001e5ff1f37261882154aca3d380df4c744b07a5b7c6f9dd11cb5ff22d4d5`
* 7ca187c70ec3 · `equity_research_lab-0.2.0-py3-none-any.whl` · SHA-256 `005dbf0811cb2d62b23e6f0cee3eb390285e713b8c72eb05cb1af3410dcf3c9a`
* 7ca187c70ec3 · `yelsky-source-7ca187c70ec3c42fbf40eece787625f959e07d84.tar.gz` · SHA-256 `09c4bc41b9b48a62c8728d4d508c8f812a75a22beb95186d979425152fb210a1`

These artifacts are source or Python engineering outputs. No deployable site package with approved new data has been issued. [Release and rollback procedure](DEC27_RUNBOOK.md#controlled-release-and-rollback) remains applicable. The [historical deployment log](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51970554856) records Worker version `e1f3bf29-3045-40a3-b6a4-c21b5b73c966` on December 26. Recapture live identity and binding state before identifying the actual rollback target. Confirm the exact candidate and get explicit owner authorization before staging, merging or deploying. Rehearse source cutoffs, browser and account isolation, asset hashes and rollback on that same approved artifact. Verify the [original Worker](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/) and monitor the next authorized refresh.
