# Management release record · 20 December 2026 UTC

**NOT RELEASE READY. 0/528 independently accepted on [`6c241ae64b3a4dd4f4aa71e2940104f9a6025668`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/6c241ae64b3a4dd4f4aa71e2940104f9a6025668).** The [pending register](DEC20_FEATURE_EVIDENCE.csv) lists every outstanding ID once in canonical order. No integration on main, staged artifact or production deployment of this candidate.

## Combined source at 12:36 UTC

Branch `astra/observed-trade-candles` contains 1301 paths at tree `50cfd05c1f06b8ff18d8cfc59c45e3e69eb8061d`. [Review the source archive](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/archive/6c241ae64b3a4dd4f4aa71e2940104f9a6025668.zip). A deployable Worker artifact and its digest still require a verified build.

Relative to [`afc1e51fcf82672e1a09ee8b3d0f1ab9fd4cf641`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/afc1e51fcf82672e1a09ee8b3d0f1ab9fd4cf641), [6 paths changed](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/afc1e51fcf82672e1a09ee8b3d0f1ab9fd4cf641...6c241ae64b3a4dd4f4aa71e2940104f9a6025668) in 2 serial commits touching 9 feature IDs. The tree differs from [#322](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/322) at 248 paths, and from current main [`1404e8518814e44c7eace4f42d16ac24e991f2b6`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/1404e8518814e44c7eace4f42d16ac24e991f2b6) at 295. Each branch starts from the preceding exact source. File comparisons include modes and object types. No workflow or release configuration changed.

The CSV distinguishes historical branch evidence from the latest combined work. `Candidate SHA` and `CI checkout SHA` refer to the earlier #322 investigation. `Successor SHA` identifies this review candidate. 196 rows include changes or additional tests after #322. 520 rows cite at least one V8 test file. File coverage does not certify the full feature. [Earlier checks and source PRs](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/378c8126c4248bfa31a1f61844759c9c17dd2ebd/docs/release/DEC20_RELEASE_HANDOFF.md) remain pinned to their original revisions.

## Changes awaiting native verification

| IDs | Exact commit and branch | Implemented scope | Test files and V8 assertions |
| --- | --- | --- | --- |
| `YEL-DEALS-019`<br>`YEL-DEALS-020`<br>`YEL-DEALS-021`<br>`YEL-DEALS-027`<br>`YEL-DEALS-037` | [`310d91b8c6a1ef84757079448263699acb573d74`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/310d91b8c6a1ef84757079448263699acb573d74)<br>`astra/treasury-rate-sensitivity` | Compare archived Treasury originals against prior issues of equal tenor. Show base dirty price, modified duration, convexity and DV01 with separate exact and second-order shock changes. Restore keyboard focus on auction selection. | `tests/test_treasury_sensitivity.cjs` (76)<br>`tests/test_treasury_sensitivity_browser.py` (pending) |
| `YEL-TERMINAL-032`<br>`YEL-TERMINAL-033`<br>`YEL-TERMINAL-034`<br>`YEL-TERMINAL-057` | [`6c241ae64b3a4dd4f4aa71e2940104f9a6025668`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/6c241ae64b3a4dd4f4aa71e2940104f9a6025668)<br>`astra/observed-trade-candles` | Derive OHLC by execution time and sequence from eligible, uncancelled trades through cutoff. Show contiguous chart windows, volume, VWAP, high and low separately when order is unresolved. | `tests/test_trade_candles.cjs` (62)<br>`tests/test_trade_candles_browser.py` (pending) |

## Verification at the combined commit

Checked 383 inputs against the Git tree. Reused only identical blob IDs with matching byte lengths. Read each changed file back from GitHub. All 21 dashboard code slots resolved and the combined script from 29 JavaScript sources compiled in V8. This checks syntax. Python report generation, native Node, the Worker and Playwright remain unverified.

The developer replay completed 218 CommonJS test files, 25,250 assertions and 88 registered node:test cases. This includes all 14 SEC filing-link tests. The compatibility harness supplies a subset of Node APIs, URL handling, asynchronous test execution, a JSON response and standard digest test helpers. An assertion count cannot establish an end-to-end pass.

### Independent checks on `6c241ae64b3a4dd4f4aa71e2940104f9a6025668`

The separate Treasury reviewer executed the calculation functions and used centered differences at ±1 bp on all six original TreasuryDirect releases. The maximum difference between analytical and finite-difference DV01 was below 0.00000017 per 100 face. The simple first coupon interval follows [31 CFR 356 Appendix B](https://www.treasurydirect.gov/files/laws-and-regulations/auction-regulations-uoc/31-cfr-part-356.pdf#page=31). Prices reproduced the six published decimals. The May high yields exceeded the prior February originals by 44.7, 29.1 and 29.6 bp for the three-, ten- and thirty-year terms. Changes compare different original issues of equal tenor. Scenario approximations diverge from full repricing as shocks grow.

| Result | Term | High yield | Clean per 100 | Treasury cover | Competitive cover |
| --- | --- | ---: | ---: | ---: | ---: |
| [2026-02-10](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/R_20260210_2.pdf) | 3Y | 3.518% | 99.948932 | 2.62 | 2.631 |
| [2026-02-11](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/R_20260211_2.pdf) | 10Y | 4.177% | 99.578196 | 2.39 | 2.393 |
| [2026-02-12](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/R_20260212_3.pdf) | 30Y | 4.750% | 99.999398 | 2.66 | 2.665 |
| [2026-05-11](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/R_20260511_3.pdf) | 3Y | 3.965% | 99.747787 | 2.54 | 2.551 |
| [2026-05-12](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/R_20260512_3.pdf) | 10Y | 4.468% | 99.256552 | 2.40 | 2.407 |
| [2026-05-13](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/R_20260513_2.pdf) | 30Y | 5.046% | 99.292811 | 2.30 | 2.306 |

| Issue | Modified duration (years) | Convexity (years²) | DV01 per 100 |
| --- | ---: | ---: | ---: |
| February 3Y | 2.818875 | 9.538097 | 0.028179803 |
| February 10Y | 8.114984 | 78.030698 | 0.080826044 |
| February 30Y | 15.898968 | 367.742239 | 0.159030446 |
| May 3Y | 2.805188 | 9.473180 | 0.027981131 |
| May 10Y | 8.018158 | 76.702436 | 0.079585475 |
| May 30Y | 15.402267 | 350.335743 | 0.152933434 |

Independent intraday QA used synthetic records of 100 shares at 10, 50 at 12 and 100 at 14. Total volume was 250 and VWAP was 12. The missing minute split the chart into two runs. A correction replaced its earlier trade. A cancellation removed it. Future receipts were ignored. Execution timestamps and sequence establish candle endpoints. Receipt timestamps have second resolution. Equal receipt times are resolved by contiguous version numbers within each trade ID. Unknown order with different prices prevents a candle at that endpoint. No live feed or redistribution entitlement has been verified.

The [Microsoft cover](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm) and [SEC index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) remain the reference for 7,426,194,552 common shares on 22 October, period ended 30 September and filing on 28 October 2026. Independent checks of the pinned source confirmed the exclusive SEC issuer cutoff rejects 27 and 28 October and permits 29 October. An inclusive public view can admit 28 October. Missing share links do not fall back to quarterly documents. Switching and clearing issuers removes stale references. The 14-case V8 replay invoked the 56 assertion sites 151 times.

Independent interface review checked the fixtures against the source, including auction keyboard focus, gap selection and controls. The browser suites for 390, 1280, 1440, 1920, 2560 and 3440 pixels have not run on this revision. Both new branch heads have zero hosted runs. The live URL could not be read from this session. No provider test, publication or SEC refresh was dispatched.

A separate offline replay exercised 10 Worker ES module tests and 375 assertions. Source files matched unchanged Git blobs and sizes. The V8 harness adapts imports and Web APIs, including streams, timers, request bodies and a deterministic placeholder nonce. Fetch was replaced by the test doubles. This gives no live provider, credential, cryptography or Cloudflare runtime assurance. The private Worker, agency contracts and provider budget tests require native dependencies.

| Worker test | Assertions |
| --- | ---: |
| `tests/test_ai_research.mjs` | 14 |
| `tests/test_charge_review.mjs` | 46 |
| `tests/test_company_deadlines.mjs` | 31 |
| `tests/test_connected.mjs` | 135 |
| `tests/test_filing_worker.mjs` | 25 |
| `tests/test_fmp_transcript.mjs` | 10 |
| `tests/test_market_ai.mjs` | 11 |
| `tests/test_online_labor.mjs` | 10 |
| `tests/test_openfigi_worker.mjs` | 29 |
| `tests/test_owner_quotes.mjs` | 64 |

IDs without a mapped JavaScript file on this candidate are `YEL-CORE-006`, `YEL-CORE-011`, `YEL-CORE-012`, `YEL-CORE-016`, `YEL-CORE-017`, `YEL-CORE-019`, `YEL-INTEL-043`, `YEL-ATLAS-075`. Their Python, browser, visual, service or external checks remain separate. The registry review routes are 218 standard, 243 provider, 30 security, 20 service, 15 visual and 2 deferred.

## Release status

All 25 open pull request heads were checked. 23 show successful runs. #323 contains release evidence only and has no run. [#322 run 50579379089](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089) failed while uploading synthetic interface previews on the earlier checkout. There are no formal GitHub reviews on the 25 open heads. Separate scoped reviews do not confer release approval.

At 12:35 UTC the artifact API showed 367 unexpired artifacts. 336 synthetic preview archives occupy 2,253,577,383 bytes, with the earliest listed preview expiry on December 26 at 02:41:13 UTC. The API cannot confirm the account's free capacity. Preserve source and release evidence. Recheck included compute and storage before upload-producing CI. The cloud executor failed its capability handshake. The desktop connection restored the controller's running state, but the selected shell is still unavailable. Restore executor access, run the native suites and test desktop widths 1280, 1440, 1920, 2560 and 3440 plus mobile. Verify all 528 behaviors independently on the same revision.

The last confirmed Graphite production promotion was [50521417680](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50521417680) from [stage 50520974719](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50520974719) for [`f7f214ae54b293cbedc5ee070a38e3bd161b339c`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/f7f214ae54b293cbedc5ee070a38e3bd161b339c). Direct verification of the currently serving Worker is pending. The rollback target must be the exact prior Worker version captured immediately before the authorized release.

## Manual release and recovery

1. Keep the independently owned source PRs separate. Resolve outstanding checks on the exact candidate and retain file reservations in [#132](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132). Keep YEL-INTEL-043 and YEL-ATLAS-075 deferred. Atlas and Exposure still need product-owner visual decisions. Security owners retain access and execution decisions. Verify authenticated encrypted sync separately from anonymous denial.
2. Before any public feed use, confirm the applicable no-cost terms and display rights for prices, exchange data, news and research. Confirm freshness and geographical scope for each transport provider. Honor Retry-After. Keep fallback coverage distinct from worldwide coverage. The prior direct EIA HTTP 403 and WTO HTTP 500 from [50466145632](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466145632) do not establish invalid credentials. Keep FRED, EIA Table 5.3 and World Bank trade alternatives attributed. Check the December 23 EIA release once available.
3. Obtain the owner's explicit decision before any merge. After approved integration on main, verify the exact resulting tree and rerun the required checks against its SHA. Reconfirm free Actions and artifact capacity. This record authorizes no workflow dispatch.
4. Before separately authorized staging, validate a successful main SEC issuer run and its unexpired input. Artifact 17315314848 from [50502685787](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50502685787) was unexpired when checked and has a scheduled expiry of 2026-12-20 15:12:28 UTC. No refresh was triggered here. [Graphite financials](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/.github/workflows/graphite-financials.yml) takes the approved SEC run ID as `source_run` and publishes to staging during the build. Check real issuer coverage, current source dates and the new `verified-graphite-site` artifact. The prior stage artifact 17322828925 belongs to the older revision. The last verified SEC input and the prior Graphite site artifact 17315862384 are distinct. Do not use a site bundle as issuer input.
5. Obtain a separate production decision for the exact staged revision. [Graphite cutover](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/.github/workflows/graphite-cutover.yml) takes the successful staging run ID as `candidate`. Verify main, artifact origin, stage identity, `release_policy=sec_issuers_v1` and exact `build_commit`. Capture the currently serving Worker version and preserve the existing D1 and private service bindings before promotion. Never substitute the legacy refresh-site workflow.
6. Smoke-test the original Worker manifest, public financials, SEC source links and eligibility dates, issuer changes, WDI totals and missing values, browser routes, daily input isolation, transport freshness, denial of anonymous private reads and authorized encrypted sync. If promotion fails, the [rollback guard](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/scripts/graphite_cutover.py) restores the captured prior Worker version only when the deployed annotation belongs to this promotion. Stop on a concurrent revision. Confirm the restored manifest, bindings and critical flows. A Git commit alone cannot identify the rollback Worker version.

<details>
<summary>Developer replay by file at 6c241ae64b3a4dd4f4aa71e2940104f9a6025668</summary>

| Test file | Assertions | Registered node:test cases |
| --- | ---: | ---: |
| `tests/test_action_review.cjs` | 53 | 6 |
| `tests/test_activity_validation.cjs` | 8 | 0 |
| `tests/test_agriculture.cjs` | 34 | 0 |
| `tests/test_air_activity.cjs` | 8 | 0 |
| `tests/test_analyst_range_review.cjs` | 50 | 0 |
| `tests/test_annual_cash_checks.cjs` | 41 | 0 |
| `tests/test_annual_cash_guard.cjs` | 41 | 4 |
| `tests/test_annual_diagnostics.cjs` | 11 | 0 |
| `tests/test_annual_factors_view.cjs` | 12 | 0 |
| `tests/test_annual_receipts.cjs` | 12 | 0 |
| `tests/test_area_anomalies.cjs` | 7 | 0 |
| `tests/test_asset_register.cjs` | 12 | 0 |
| `tests/test_atlas_observations.cjs` | 3988 | 0 |
| `tests/test_auction_yields.cjs` | 79 | 0 |
| `tests/test_auditor_history.cjs` | 26 | 0 |
| `tests/test_bank_credit.cjs` | 392 | 0 |
| `tests/test_bank_stress.cjs` | 320 | 0 |
| `tests/test_board_elections.cjs` | 194 | 0 |
| `tests/test_bond_math.cjs` | 21 | 0 |
| `tests/test_brain_concept_search.cjs` | 60 | 0 |
| `tests/test_brain_decision.cjs` | 24 | 0 |
| `tests/test_brain_source_identity.cjs` | 53 | 0 |
| `tests/test_bulk_match.cjs` | 13 | 0 |
| `tests/test_calendar_feed_boundaries.cjs` | 174 | 0 |
| `tests/test_cash_conversion_audit.cjs` | 65 | 0 |
| `tests/test_census_graduate_history.cjs` | 408 | 0 |
| `tests/test_chart_issuer_context.cjs` | 43 | 4 |
| `tests/test_climate_ensembles.cjs` | 6 | 0 |
| `tests/test_close_versions.cjs` | 27 | 0 |
| `tests/test_command_directory.cjs` | 50 | 0 |
| `tests/test_command_research.cjs` | 81 | 0 |
| `tests/test_commodity_codes.cjs` | 14 | 0 |
| `tests/test_constituent_review.cjs` | 16 | 0 |
| `tests/test_contract_comparison.cjs` | 26 | 0 |
| `tests/test_contract_precision.cjs` | 25 | 0 |
| `tests/test_contract_scope.cjs` | 35 | 0 |
| `tests/test_corridor_activity.cjs` | 7 | 0 |
| `tests/test_country_cycle.cjs` | 17 | 0 |
| `tests/test_country_fundamentals.cjs` | 12 | 0 |
| `tests/test_country_receipts.cjs` | 20 | 2 |
| `tests/test_coverage_desk.cjs` | 65 | 3 |
| `tests/test_credit_review.cjs` | 12 | 0 |
| `tests/test_crew_contracts.cjs` | 23 | 0 |
| `tests/test_crop_trade.cjs` | 208 | 0 |
| `tests/test_curve_moves.cjs` | 61 | 5 |
| `tests/test_customs_districts.cjs` | 19 | 0 |
| `tests/test_daily_desk.cjs` | 166 | 0 |
| `tests/test_dated_macro_comparisons.cjs` | 76 | 0 |
| `tests/test_dated_study_basis.cjs` | 65 | 0 |
| `tests/test_deal_directory.cjs` | 22 | 0 |
| `tests/test_deal_models.cjs` | 32 | 0 |
| `tests/test_debt_directory.cjs` | 14 | 0 |
| `tests/test_decision_report.cjs` | 15 | 0 |
| `tests/test_derivative_contracts.cjs` | 49 | 0 |
| `tests/test_desk_navigation.cjs` | 208 | 0 |
| `tests/test_desk_pin_order.cjs` | 55 | 0 |
| `tests/test_desktop_weight_coverage.cjs` | 60 | 0 |
| `tests/test_digital_liquidity.cjs` | 8 | 0 |
| `tests/test_digital_market_review.cjs` | 48 | 0 |
| `tests/test_digital_supply.cjs` | 8 | 0 |
| `tests/test_disclosed_patents.cjs` | 161 | 0 |
| `tests/test_disclosure_cases.cjs` | 150 | 0 |
| `tests/test_disclosure_events.cjs` | 377 | 0 |
| `tests/test_disclosure_pairs.cjs` | 10 | 0 |
| `tests/test_earth_catalog.cjs` | 9 | 0 |
| `tests/test_economic_accounts.cjs` | 16 | 0 |
| `tests/test_energy_assets.cjs` | 12 | 0 |
| `tests/test_entity_crosswalk.cjs` | 34 | 0 |
| `tests/test_eps_disclosures.cjs` | 152 | 0 |
| `tests/test_eps_share_bridge.cjs` | 38 | 0 |
| `tests/test_equity_value_bridge.cjs` | 213 | 0 |
| `tests/test_evidence_lab.cjs` | 14 | 0 |
| `tests/test_evidence_tables.cjs` | 59 | 4 |
| `tests/test_exposure_preview.cjs` | 49 | 4 |
| `tests/test_fed_fx_studies.cjs` | 653 | 0 |
| `tests/test_fed_risk_history.cjs` | 102 | 0 |
| `tests/test_filed_comparison.cjs` | 187 | 0 |
| `tests/test_filing_clock.cjs` | 20 | 0 |
| `tests/test_filing_digest.cjs` | 72 | 0 |
| `tests/test_filing_event_history.cjs` | 68 | 0 |
| `tests/test_filing_language_sources.cjs` | 67 | 0 |
| `tests/test_filing_monitor.cjs` | 7 | 0 |
| `tests/test_filing_notes.cjs` | 113 | 0 |
| `tests/test_financial_packet_identity.cjs` | 31 | 2 |
| `tests/test_fisheries.cjs` | 9 | 0 |
| `tests/test_flight_budget.cjs` | 16 | 2 |
| `tests/test_flight_reports.cjs` | 7 | 0 |
| `tests/test_forecast_review.cjs` | 17 | 0 |
| `tests/test_forecast_score.cjs` | 56 | 0 |
| `tests/test_fund_disclosures.cjs` | 18 | 0 |
| `tests/test_fund_operations.cjs` | 14 | 0 |
| `tests/test_futures_curve.cjs` | 118 | 0 |
| `tests/test_fx_reference_edition.cjs` | 3128 | 0 |
| `tests/test_generation_mix.cjs` | 7 | 0 |
| `tests/test_global_releases.cjs` | 45 | 0 |
| `tests/test_gp_public_curve.cjs` | 17 | 3 |
| `tests/test_grant_review.cjs` | 17 | 0 |
| `tests/test_graphite_plots.cjs` | 14 | 0 |
| `tests/test_grid_intervals.cjs` | 13 | 0 |
| `tests/test_hedge_candidates.cjs` | 14 | 0 |
| `tests/test_identifier_desk.cjs` | 57 | 0 |
| `tests/test_innovation_records.cjs` | 6 | 0 |
| `tests/test_interest_timeline.cjs` | 12 | 0 |
| `tests/test_intraday_sample.cjs` | 18 | 0 |
| `tests/test_investment_cash_path.cjs` | 33 | 0 |
| `tests/test_issuer_accounts.cjs` | 121 | 8 |
| `tests/test_issuer_business_evidence.cjs` | 89 | 0 |
| `tests/test_issuer_coverage_heatmap.cjs` | 112 | 0 |
| `tests/test_issuer_directory.cjs` | 16 | 0 |
| `tests/test_issuer_disclosures.cjs` | 28 | 0 |
| `tests/test_issuer_journal.cjs` | 50 | 0 |
| `tests/test_issuer_relationships.cjs` | 104 | 0 |
| `tests/test_issuer_risk_receipts.cjs` | 55 | 0 |
| `tests/test_issuer_roles.cjs` | 15 | 0 |
| `tests/test_labor_vintages.cjs` | 12 | 0 |
| `tests/test_linked_provenance.cjs` | 46 | 0 |
| `tests/test_listing_reader.cjs` | 9 | 0 |
| `tests/test_macro_comparison_layout.cjs` | 245 | 0 |
| `tests/test_macro_evidence.cjs` | 33 | 0 |
| `tests/test_market_activity.cjs` | 22 | 0 |
| `tests/test_market_views.cjs` | 13 | 0 |
| `tests/test_model_suite_js.cjs` | 45 | 0 |
| `tests/test_nass_planting.cjs` | 601 | 0 |
| `tests/test_nass_yields.cjs` | 2039 | 0 |
| `tests/test_news_source_time.cjs` | 100 | 0 |
| `tests/test_notice_races.cjs` | 134 | 5 |
| `tests/test_ntrs_citations.cjs` | 59 | 0 |
| `tests/test_operating_screens.cjs` | 22 | 0 |
| `tests/test_option_risk.cjs` | 25 | 0 |
| `tests/test_owner_pairs.cjs` | 7 | 0 |
| `tests/test_ownership_events.cjs` | 13 | 0 |
| `tests/test_panel_dock.cjs` | 28 | 0 |
| `tests/test_partner_edges_view.cjs` | 77 | 0 |
| `tests/test_passage_review.cjs` | 28 | 0 |
| `tests/test_payments_releases.cjs` | 291 | 0 |
| `tests/test_period_bridge.cjs` | 219 | 0 |
| `tests/test_policy_decisions.cjs` | 297 | 0 |
| `tests/test_policy_series.cjs` | 8 | 0 |
| `tests/test_port_activity.cjs` | 8 | 0 |
| `tests/test_port_distance.cjs` | 46 | 4 |
| `tests/test_portfolio_pair_alignment.cjs` | 30 | 0 |
| `tests/test_portfolio_reports.cjs` | 15 | 0 |
| `tests/test_portfolio_risk.cjs` | 152 | 0 |
| `tests/test_position_reports.cjs` | 14 | 0 |
| `tests/test_power_continuity.cjs` | 35 | 0 |
| `tests/test_price_notifications.cjs` | 108 | 0 |
| `tests/test_price_window.cjs` | 15 | 0 |
| `tests/test_private_sync.cjs` | 5 | 0 |
| `tests/test_project_records.cjs` | 6 | 0 |
| `tests/test_provider_status_summary.cjs` | 83 | 0 |
| `tests/test_proxy_review.cjs` | 28 | 0 |
| `tests/test_public_awards.cjs` | 10 | 0 |
| `tests/test_public_connection_navigation.cjs` | 21 | 0 |
| `tests/test_public_filing_desk.cjs` | 104 | 0 |
| `tests/test_public_health.cjs` | 9 | 0 |
| `tests/test_public_offer_receipts.cjs` | 52 | 0 |
| `tests/test_public_series_integrity.cjs` | 180 | 0 |
| `tests/test_publication_trends.cjs` | 14 | 0 |
| `tests/test_published_cohort.cjs` | 10 | 0 |
| `tests/test_published_date_links.cjs` | 41 | 0 |
| `tests/test_published_markets.cjs` | 29 | 0 |
| `tests/test_receipt_print_selection.cjs` | 27 | 0 |
| `tests/test_regulator_notices.cjs` | 23 | 0 |
| `tests/test_relationship_navigation.cjs` | 67 | 0 |
| `tests/test_release_analysis.cjs` | 27 | 0 |
| `tests/test_reported_capital_structure.cjs` | 77 | 0 |
| `tests/test_reported_dependencies.cjs` | 88 | 0 |
| `tests/test_research_checks.cjs` | 93 | 7 |
| `tests/test_research_note_integrity.cjs` | 48 | 0 |
| `tests/test_research_screen.cjs` | 36 | 0 |
| `tests/test_residential_electricity.cjs` | 240 | 0 |
| `tests/test_restatement_receipts.cjs` | 188 | 0 |
| `tests/test_return_driver_attribution.cjs` | 64 | 0 |
| `tests/test_return_opening_receipts.cjs` | 23 | 0 |
| `tests/test_review_graph.cjs` | 56 | 5 |
| `tests/test_reviewed_snapshot_changes.cjs` | 49 | 0 |
| `tests/test_rolling_risk.cjs` | 16 | 0 |
| `tests/test_saved_universe.cjs` | 14 | 0 |
| `tests/test_scan_js.cjs` | 23 | 0 |
| `tests/test_schedule_d.cjs` | 37 | 0 |
| `tests/test_sec_compare.cjs` | 24 | 0 |
| `tests/test_sec_contract.cjs` | 16 | 0 |
| `tests/test_segment_recasts.cjs` | 193 | 0 |
| `tests/test_sensor_notice.cjs` | 66 | 0 |
| `tests/test_service_extracts.cjs` | 11 | 0 |
| `tests/test_site_directory.cjs` | 9 | 0 |
| `tests/test_snapshot_watch.cjs` | 14 | 0 |
| `tests/test_source_spread.cjs` | 26 | 0 |
| `tests/test_specified_interests.cjs` | 435 | 0 |
| `tests/test_state_quarterly.cjs` | 1930 | 0 |
| `tests/test_statement_outflows.cjs` | 59 | 6 |
| `tests/test_surface_observations.cjs` | 20 | 0 |
| `tests/test_terminal_filing_links.cjs` | 151 | 14 |
| `tests/test_terminal_math.cjs` | 33 | 0 |
| `tests/test_trade_balance.cjs` | 18 | 0 |
| `tests/test_trade_baseline.cjs` | 26 | 0 |
| `tests/test_trade_candles.cjs` | 62 | 0 |
| `tests/test_trade_direction_review.cjs` | 40 | 0 |
| `tests/test_trade_edges.cjs` | 11 | 0 |
| `tests/test_trade_exposure.cjs` | 19 | 0 |
| `tests/test_transport_costs.cjs` | 6 | 0 |
| `tests/test_transport_intensity.cjs` | 6 | 0 |
| `tests/test_transport_receipts.cjs` | 205 | 0 |
| `tests/test_treasury_sensitivity.cjs` | 76 | 0 |
| `tests/test_treasury_spread.cjs` | 15 | 0 |
| `tests/test_uk_evidence_review.cjs` | 53 | 0 |
| `tests/test_uk_record_eligibility.cjs` | 60 | 0 |
| `tests/test_uk_screen.cjs` | 32 | 0 |
| `tests/test_us_partner_evidence.cjs` | 74 | 0 |
| `tests/test_valuation_js.cjs` | 48 | 0 |
| `tests/test_vault_merge.cjs` | 4 | 0 |
| `tests/test_venue_sessions.cjs` | 32 | 0 |
| `tests/test_venue_volume_reports.cjs` | 67 | 0 |
| `tests/test_wdi_cycle_history.cjs` | 39 | 0 |
| `tests/test_workbench_js.cjs` | 18 | 0 |
| `tests/test_workspace_orientation.cjs` | 140 | 0 |
| `tests/test_world_compare.cjs` | 74 | 0 |
| `tests/test_world_updates.cjs` | 15 | 0 |

</details>
