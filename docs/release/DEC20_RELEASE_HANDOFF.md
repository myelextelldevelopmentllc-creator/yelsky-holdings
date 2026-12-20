# Management release record · 20 December 2026 UTC

**NOT RELEASE READY. 0/528 independently accepted on [`714a696b432d300f78afc0cd5d462e5a9a9032a0`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/714a696b432d300f78afc0cd5d462e5a9a9032a0).** The [pending register](DEC20_FEATURE_EVIDENCE.csv) lists every outstanding ID once in canonical order. No integration on main, staged artifact or production deployment of this candidate.

## Combined source at 07:51 UTC

Branch `astra/sec-coverage-heatmap` contains 1156 paths at tree `32d01df9c8cf313bec3894afab8da58c694a32f8`. [Review the source archive](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/archive/714a696b432d300f78afc0cd5d462e5a9a9032a0.zip). A deployable Worker artifact and its digest still require a verified build.

Relative to [`e08ee52be3f0d5c340d28043cef316a9f4d103ea`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/e08ee52be3f0d5c340d28043cef316a9f4d103ea), [30 paths changed](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/e08ee52be3f0d5c340d28043cef316a9f4d103ea...714a696b432d300f78afc0cd5d462e5a9a9032a0) in 6 serial commits touching 13 feature IDs. The tree differs from [#322](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/322) at 93 paths, and from current main [`1404e8518814e44c7eace4f42d16ac24e991f2b6`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/1404e8518814e44c7eace4f42d16ac24e991f2b6) at 145. Each branch starts from the preceding exact source. File comparisons include modes and object types. No workflow or release configuration changed.

The CSV distinguishes historical branch evidence from the latest combined work. `Candidate SHA` and `CI checkout SHA` refer to the earlier #322 investigation. `Successor SHA` identifies this review candidate. 70 rows include changes or additional tests after #322. 509 rows cite at least one V8 test file. File coverage does not certify the full feature. [Earlier checks and source PRs](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/a1cc012c299f1eda67f6ddde8f9540916adb68d4/docs/release/DEC20_RELEASE_HANDOFF.md) remain pinned to their original revisions.

## Changes awaiting native verification

| IDs | Exact commit and branch | Implemented scope | Test files and V8 assertions |
| --- | --- | --- | --- |
| `YEL-UI-001`<br>`YEL-UI-020`<br>`YEL-UI-024`<br>`YEL-UI-002`<br>`YEL-TERMINAL-001`<br>`YEL-TERMINAL-002`<br>`YEL-TERMINAL-050` | [`46687974da94a72ea01a9a528680e5bf6cbfb912`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/46687974da94a72ea01a9a528680e5bf6cbfb912)<br>`astra/publication-navigation-state` | Desk, Economy and WDI navigation now preserve heading, focus, history and selected controls. The issuer browser scenario uses the Graphite picker. | `tests/test_workspace_orientation.cjs` (140)<br>`tests/test_workspace_orientation_browser.py` (pending)<br>`tests/test_issuer_business_browser.py` (pending) |
| `YEL-ATLAS-020`<br>`YEL-MACRO-065` | [`67053f5aa5f8a10ea92178005ac4eff1ec93fa58`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/67053f5aa5f8a10ea92178005ac4eff1ec93fa58)<br>`astra/dated-us-partner-evidence` | October and year-to-date US goods trade by 233 partners plus world, reported balance and matched 2025 comparison in FT900 exhibits 4/4a. Independent branch comparison matched all 468 rows and 3,744 amount positions. | `tests/test_us_partner_evidence.cjs` (74)<br>`tests/test_us_partner_browser.py` (pending)<br>`tests/test_us_partner_report.py` (pending) |
| `YEL-ATLAS-058` | [`dcc9304c3e6df695e09ddb26658b7089cdafe1bc`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/dcc9304c3e6df695e09ddb26658b7089cdafe1bc)<br>`astra/terra-archive-evidence` | Dated Terra notices cover mission archive, MODIS end and Version 7 processing separately. Independent review checked 11 date cases. | `tests/test_sensor_notice.cjs` (66)<br>`tests/test_terra_archive_browser.py` (pending)<br>`tests/browser_sensor_notice.py` (pending) |
| `YEL-MACRO-013` | [`591e719f3a4dfe11ae445ff96dd094615ab20ac4`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/591e719f3a4dfe11ae445ff96dd094615ab20ac4)<br>`astra/dated-exchange-references` | Official FX reference history includes 13 weekly Federal Reserve H.10 releases and a dated ECB edition. Published and derived pairs, reciprocal values, release-date eligibility and missing observations are distinguished. | `tests/test_fx_reference_edition.cjs` (3128)<br>`tests/test_fx_reference_browser.py` (pending)<br>`tests/test_fx_reference_report.py` (pending) |
| `YEL-TERMINAL-058` | [`84c516d903746081c60eb2a6688f493f0d3825ed`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/84c516d903746081c60eb2a6688f493f0d3825ed)<br>`astra/dated-equity-value-bridge` | Models displays ten SEC capitalization tables for Realty Income and Healthpeak. Filed common stock, partnership units, debt and issuer-specific EV reconcile with publication dates and rounding. Independently checked the two series and sampled exhibits. | `tests/test_equity_value_bridge.cjs` (213)<br>`tests/test_equity_value_bridge_browser.py` (pending)<br>`tests/test_issuer_capitalization_report.py` (pending) |
| `YEL-TERMINAL-035` | [`714a696b432d300f78afc0cd5d462e5a9a9032a0`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/714a696b432d300f78afc0cd5d462e5a9a9032a0)<br>`astra/sec-coverage-heatmap` | The Monitor exposes SEC annual filing age by SIC and signed historical H.10 currency moves with reciprocal direction, missing observations, dates and cell evidence. | `tests/test_issuer_coverage_heatmap.cjs` (112)<br>`tests/test_issuer_coverage_browser.py` (pending) |

## Verification at the combined commit

Checked 238 inputs against the Git tree. Reused only identical blob IDs with matching byte lengths. Read each changed file back from GitHub. All 21 dashboard code slots resolved and the combined script from 29 JavaScript sources compiled in V8. This checks syntax. Python report generation, native Node, the Worker and Playwright remain unverified.

The developer replay completed 165 CommonJS test files, 16,289 assertions and 74 registered node:test cases. This includes all nine SEC filing-link tests. The compatibility harness supplies a subset of Node APIs, URL handling, asynchronous test execution, a JSON response and standard digest test helpers. An assertion count cannot establish an end-to-end pass.

- Independent checks on this exact source validated the [Microsoft filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) for 7,426,194,552 shares on October 22, 2026, the September 30 quarter and October 28 filing. The exclusive cutoff excludes October 28 and allows October 29. The review inspected the issuer-switch tests. The linked trailing operating cash flow of $195,878 million less $135,921 million of capital spending gives $59,957 million. A fresh browser run is still required.
- A separate reviewer executed six Monitor checks on the combined head, including Microsoft's July filing-agent accession, 144 days of age, the correct interval and future and malformed record exclusion. Direct source review and tests for the six earlier heads remain filed against those specific commits.
- The Census branch comparison covered [468 goods records](https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf), including 276 nulls. Independent FX comparison found 1,426 H.10 values and 69 ND entries plus 29 ECB published rates. Review used [Federal Reserve weekly tables](https://www.federalreserve.gov/releases/h10/20261214/) and indexed content of the [dated ECB PDF](https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2026/12/20261218.pdf). Direct Earthdata forum and ECB PDF fetches were unavailable in the reader. The archived publications are historical observations.
- Independent SEC review reproduced the ten dated model calculations and sampled original exhibits. The two formulas are distinct. Realty Income deducts cash and includes outside units. Healthpeak adds both debt lines to total equity. See [Realty Income](https://www.sec.gov/Archives/edgar/data/726728/000072672826000044/realtyincomeq22026supple.htm) and [Healthpeak](https://www.sec.gov/Archives/edgar/data/765880/000162828026068878/ex99209302026.pdf#page=11).
- The [additional calendar and ACS replay](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7882632062) applies to the previous e08ee52 revision. It checked 174 calendar assertions and 384 ACS cases.
- Another independent review checked the generated issuer report wiring for FX, Census and Terra, and reproduced FX and Census sample arithmetic on the combined commit. This data is limited to issuer reports. Static references do not establish rights for automated data services.

IDs without a mapped JavaScript file on this candidate are `YEL-CORE-006`, `YEL-CORE-011`, `YEL-CORE-012`, `YEL-EXPOSURE-001`, `YEL-EXPOSURE-002`, `YEL-EXPOSURE-004`, `YEL-EXPOSURE-005`, `YEL-EXPOSURE-019`, `YEL-EXPOSURE-023`, `YEL-EXPOSURE-024`, `YEL-BRAIN-002`, `YEL-BRAIN-003`, `YEL-UI-010`, `YEL-CORE-016`, `YEL-DIGITAL-001`, `YEL-CORE-017`, `YEL-CORE-019`, `YEL-INTEL-043`, `YEL-ATLAS-075`. Their Python, browser, visual, service or external checks remain separate. The registry review routes are 218 standard, 243 provider, 30 security, 20 service, 15 visual and 2 deferred.

## Release status

All 25 open pull request heads were checked. 23 show successful runs. #323 contains release evidence only and has no run. [#322 run 50579379089](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089) failed while uploading synthetic interface previews on the earlier checkout. There are no formal GitHub reviews on the 25 open heads. Separate scoped reviews do not confer release approval.

At 07:48 UTC the artifact API showed 367 unexpired artifacts. 336 synthetic preview archives occupy 2,253,577,383 bytes, with the earliest listed preview expiry on December 26 at 02:41:13 UTC. The API cannot confirm the account's free capacity. Preserve source and release evidence. Recheck included compute and storage before upload-producing CI. The selected cloud instance still rejects shell access after a capability handshake failure. Restore executor access, run the native suites and test desktop widths 1280, 1440, 1920, 2560 and 3440 plus mobile. Verify all 528 behaviors independently on the same revision.

The last confirmed Graphite production promotion was [50521417680](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50521417680) from [stage 50520974719](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50520974719) for [`f7f214ae54b293cbedc5ee070a38e3bd161b339c`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/f7f214ae54b293cbedc5ee070a38e3bd161b339c). Direct verification of the currently serving Worker is pending. The rollback target must be the exact prior Worker version captured immediately before the authorized release.

## Manual release and recovery

1. Keep the independently owned source PRs separate. Resolve outstanding checks on the exact candidate and retain file reservations in [#132](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132). Keep YEL-INTEL-043 and YEL-ATLAS-075 deferred. Atlas and Exposure still need product-owner visual decisions. Security owners retain access and execution decisions. Verify authenticated encrypted sync separately from anonymous denial.
2. Before any public feed use, confirm the applicable no-cost terms and display rights for prices, exchange data, news and research. Confirm freshness and geographical scope for each transport provider. Honor Retry-After. Keep fallback coverage distinct from worldwide coverage. The prior direct EIA HTTP 403 and WTO HTTP 500 from [50466145632](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466145632) do not establish invalid credentials. Keep FRED, EIA Table 5.3 and World Bank trade alternatives attributed. Check the December 23 EIA release once available.
3. Obtain the owner's explicit decision before any merge. After approved integration on main, verify the exact resulting tree and rerun the required checks against its SHA. Reconfirm free Actions and artifact capacity. This record authorizes no workflow dispatch.
4. Before separately authorized staging, validate a successful main SEC issuer run and its unexpired input. Artifact 17315314848 from [50502685787](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50502685787) was unexpired when checked and has a scheduled expiry of 2026-12-20 15:12:28 UTC. No refresh was triggered here. [Graphite financials](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/.github/workflows/graphite-financials.yml) takes the approved SEC run ID as `source_run` and publishes to staging during the build. Check real issuer coverage, current source dates and the new `verified-graphite-site` artifact. The prior stage artifact 17322828925 belongs to the older revision. The last verified SEC input and the prior Graphite site artifact 17315862384 are distinct. Do not use a site bundle as issuer input.
5. Obtain a separate production decision for the exact staged revision. [Graphite cutover](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/.github/workflows/graphite-cutover.yml) takes the successful staging run ID as `candidate`. Verify main, artifact origin, stage identity, `release_policy=sec_issuers_v1` and exact `build_commit`. Capture the currently serving Worker version and preserve the existing D1 and private service bindings before promotion. Never substitute the legacy refresh-site workflow.
6. Smoke-test the original Worker manifest, public financials, SEC source links and eligibility dates, issuer changes, WDI totals and missing values, browser routes, daily input isolation, transport freshness, denial of anonymous private reads and authorized encrypted sync. If promotion fails, the [rollback guard](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/scripts/graphite_cutover.py) restores the captured prior Worker version only when the deployed annotation belongs to this promotion. Stop on a concurrent revision. Confirm the restored manifest, bindings and critical flows. A Git commit alone cannot identify the rollback Worker version.

<details>
<summary>Developer replay by file at 714a696b432d300f78afc0cd5d462e5a9a9032a0</summary>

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
| `tests/test_auditor_history.cjs` | 26 | 0 |
| `tests/test_bond_math.cjs` | 21 | 0 |
| `tests/test_brain_decision.cjs` | 24 | 0 |
| `tests/test_bulk_match.cjs` | 13 | 0 |
| `tests/test_calendar_feed_boundaries.cjs` | 174 | 0 |
| `tests/test_climate_ensembles.cjs` | 6 | 0 |
| `tests/test_command_directory.cjs` | 50 | 0 |
| `tests/test_commodity_codes.cjs` | 14 | 0 |
| `tests/test_constituent_review.cjs` | 16 | 0 |
| `tests/test_contract_comparison.cjs` | 26 | 0 |
| `tests/test_contract_scope.cjs` | 35 | 0 |
| `tests/test_corridor_activity.cjs` | 7 | 0 |
| `tests/test_country_cycle.cjs` | 17 | 0 |
| `tests/test_country_fundamentals.cjs` | 12 | 0 |
| `tests/test_country_receipts.cjs` | 20 | 2 |
| `tests/test_coverage_desk.cjs` | 65 | 3 |
| `tests/test_credit_review.cjs` | 12 | 0 |
| `tests/test_crop_trade.cjs` | 208 | 0 |
| `tests/test_curve_moves.cjs` | 61 | 5 |
| `tests/test_customs_districts.cjs` | 19 | 0 |
| `tests/test_daily_desk.cjs` | 166 | 0 |
| `tests/test_dated_macro_comparisons.cjs` | 76 | 0 |
| `tests/test_deal_directory.cjs` | 22 | 0 |
| `tests/test_deal_models.cjs` | 32 | 0 |
| `tests/test_debt_directory.cjs` | 14 | 0 |
| `tests/test_decision_report.cjs` | 15 | 0 |
| `tests/test_derivative_contracts.cjs` | 49 | 0 |
| `tests/test_desk_navigation.cjs` | 155 | 0 |
| `tests/test_desktop_weight_coverage.cjs` | 60 | 0 |
| `tests/test_digital_liquidity.cjs` | 8 | 0 |
| `tests/test_digital_supply.cjs` | 8 | 0 |
| `tests/test_disclosure_events.cjs` | 377 | 0 |
| `tests/test_disclosure_pairs.cjs` | 10 | 0 |
| `tests/test_earth_catalog.cjs` | 9 | 0 |
| `tests/test_economic_accounts.cjs` | 16 | 0 |
| `tests/test_energy_assets.cjs` | 12 | 0 |
| `tests/test_entity_crosswalk.cjs` | 34 | 0 |
| `tests/test_eps_share_bridge.cjs` | 23 | 0 |
| `tests/test_equity_value_bridge.cjs` | 213 | 0 |
| `tests/test_evidence_lab.cjs` | 14 | 0 |
| `tests/test_evidence_tables.cjs` | 59 | 4 |
| `tests/test_exposure_preview.cjs` | 49 | 4 |
| `tests/test_filed_comparison.cjs` | 187 | 0 |
| `tests/test_filing_clock.cjs` | 20 | 0 |
| `tests/test_filing_digest.cjs` | 72 | 0 |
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
| `tests/test_identifier_desk.cjs` | 17 | 0 |
| `tests/test_innovation_records.cjs` | 6 | 0 |
| `tests/test_interest_timeline.cjs` | 12 | 0 |
| `tests/test_intraday_sample.cjs` | 18 | 0 |
| `tests/test_issuer_accounts.cjs` | 121 | 8 |
| `tests/test_issuer_business_evidence.cjs` | 89 | 0 |
| `tests/test_issuer_coverage_heatmap.cjs` | 112 | 0 |
| `tests/test_issuer_directory.cjs` | 16 | 0 |
| `tests/test_issuer_disclosures.cjs` | 28 | 0 |
| `tests/test_issuer_journal.cjs` | 50 | 0 |
| `tests/test_issuer_roles.cjs` | 15 | 0 |
| `tests/test_labor_vintages.cjs` | 12 | 0 |
| `tests/test_linked_provenance.cjs` | 46 | 0 |
| `tests/test_listing_reader.cjs` | 9 | 0 |
| `tests/test_macro_evidence.cjs` | 33 | 0 |
| `tests/test_market_activity.cjs` | 22 | 0 |
| `tests/test_market_views.cjs` | 13 | 0 |
| `tests/test_model_suite_js.cjs` | 45 | 0 |
| `tests/test_nass_yields.cjs` | 2039 | 0 |
| `tests/test_news_source_time.cjs` | 100 | 0 |
| `tests/test_ntrs_citations.cjs` | 59 | 0 |
| `tests/test_operating_screens.cjs` | 22 | 0 |
| `tests/test_option_risk.cjs` | 25 | 0 |
| `tests/test_owner_pairs.cjs` | 7 | 0 |
| `tests/test_ownership_events.cjs` | 13 | 0 |
| `tests/test_panel_dock.cjs` | 28 | 0 |
| `tests/test_passage_review.cjs` | 28 | 0 |
| `tests/test_period_bridge.cjs` | 219 | 0 |
| `tests/test_policy_decisions.cjs` | 297 | 0 |
| `tests/test_policy_series.cjs` | 8 | 0 |
| `tests/test_port_activity.cjs` | 8 | 0 |
| `tests/test_port_distance.cjs` | 46 | 4 |
| `tests/test_portfolio_reports.cjs` | 15 | 0 |
| `tests/test_portfolio_risk.cjs` | 152 | 0 |
| `tests/test_position_reports.cjs` | 14 | 0 |
| `tests/test_power_continuity.cjs` | 35 | 0 |
| `tests/test_price_notifications.cjs` | 108 | 0 |
| `tests/test_price_window.cjs` | 15 | 0 |
| `tests/test_private_sync.cjs` | 5 | 0 |
| `tests/test_project_records.cjs` | 6 | 0 |
| `tests/test_provider_status_summary.cjs` | 40 | 0 |
| `tests/test_proxy_review.cjs` | 28 | 0 |
| `tests/test_public_awards.cjs` | 10 | 0 |
| `tests/test_public_filing_desk.cjs` | 104 | 0 |
| `tests/test_public_health.cjs` | 9 | 0 |
| `tests/test_public_series_integrity.cjs` | 180 | 0 |
| `tests/test_publication_trends.cjs` | 14 | 0 |
| `tests/test_published_cohort.cjs` | 10 | 0 |
| `tests/test_published_markets.cjs` | 29 | 0 |
| `tests/test_regulator_notices.cjs` | 23 | 0 |
| `tests/test_release_analysis.cjs` | 27 | 0 |
| `tests/test_research_checks.cjs` | 93 | 7 |
| `tests/test_research_note_integrity.cjs` | 48 | 0 |
| `tests/test_research_screen.cjs` | 36 | 0 |
| `tests/test_review_graph.cjs` | 56 | 5 |
| `tests/test_rolling_risk.cjs` | 16 | 0 |
| `tests/test_saved_universe.cjs` | 14 | 0 |
| `tests/test_scan_js.cjs` | 23 | 0 |
| `tests/test_sec_compare.cjs` | 24 | 0 |
| `tests/test_sec_contract.cjs` | 16 | 0 |
| `tests/test_sensor_notice.cjs` | 66 | 0 |
| `tests/test_service_extracts.cjs` | 11 | 0 |
| `tests/test_site_directory.cjs` | 9 | 0 |
| `tests/test_snapshot_watch.cjs` | 14 | 0 |
| `tests/test_source_spread.cjs` | 26 | 0 |
| `tests/test_statement_outflows.cjs` | 59 | 6 |
| `tests/test_surface_observations.cjs` | 20 | 0 |
| `tests/test_terminal_filing_links.cjs` | 31 | 9 |
| `tests/test_terminal_math.cjs` | 33 | 0 |
| `tests/test_trade_balance.cjs` | 18 | 0 |
| `tests/test_trade_baseline.cjs` | 26 | 0 |
| `tests/test_trade_direction_review.cjs` | 40 | 0 |
| `tests/test_trade_edges.cjs` | 11 | 0 |
| `tests/test_trade_exposure.cjs` | 19 | 0 |
| `tests/test_transport_costs.cjs` | 6 | 0 |
| `tests/test_transport_intensity.cjs` | 6 | 0 |
| `tests/test_transport_receipts.cjs` | 205 | 0 |
| `tests/test_treasury_spread.cjs` | 15 | 0 |
| `tests/test_uk_record_eligibility.cjs` | 60 | 0 |
| `tests/test_uk_screen.cjs` | 32 | 0 |
| `tests/test_us_partner_evidence.cjs` | 74 | 0 |
| `tests/test_valuation_js.cjs` | 48 | 0 |
| `tests/test_vault_merge.cjs` | 4 | 0 |
| `tests/test_venue_sessions.cjs` | 32 | 0 |
| `tests/test_workbench_js.cjs` | 18 | 0 |
| `tests/test_workspace_orientation.cjs` | 140 | 0 |
| `tests/test_world_compare.cjs` | 74 | 0 |
| `tests/test_world_updates.cjs` | 15 | 0 |

</details>
