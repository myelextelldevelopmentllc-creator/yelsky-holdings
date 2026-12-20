# Management release record · 20 December 2026 UTC

**NOT RELEASE READY. Independent acceptance is 0/528 on [e08ee52be3f0d5c340d28043cef316a9f4d103ea](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/e08ee52be3f0d5c340d28043cef316a9f4d103ea).** [All outstanding IDs](DEC20_FEATURE_EVIDENCE.csv) occur once, in registry order. This branch has no staged artifact or deployment. Review of an individual calculation or interaction leaves the full feature pending.

## Combined source at 07:05 UTC

The new branch is `astra/trade-direction-review`. Its Git tree is `e21eb6b850292e146bbec0ccf86d6b16c670f235` with 1,139 files. The [source archive](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/archive/e08ee52be3f0d5c340d28043cef316a9f4d103ea.zip) is for review. The final Worker package and digest still require a successful build. There are [43 changed paths since the 05:30 handoff](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/96a3bd2ed602984de83adecaac7e1c5b64d6df2d...e08ee52be3f0d5c340d28043cef316a9f4d103ea), [74 since #322](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/e9a55587c68808200bd648db6b0b81179ba0e759...e08ee52be3f0d5c340d28043cef316a9f4d103ea) and [128 since main](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/1404e8518814e44c7eace4f42d16ac24e991f2b6...e08ee52be3f0d5c340d28043cef316a9f4d103ea). All 13 new branch heads returned zero Actions runs. No product PR was changed. The active PRs, their original review status and #322 test checkout remain separate from this branch.

The canonical registry blob is `dd28793db59e4544132e3ae6bf5306061f2a350a`. The preceding [record](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/92848be6cc76686965d715b7fc7dc69929078f4b/docs/release/DEC20_FEATURE_EVIDENCE.csv) remains available. The updated CSV preserves previous status, sources, gate, action, owner and PR references. Read the **Successor** columns for this branch. There are 62 IDs with subsequent code changes after #322, including 32 touched in this batch. 505 have at least one file-level V8 reference and 23 have none. File names are leads for reviewers. File counts repeat across rows and cannot be summed as feature results. The registered 218 standard, 243 provider, 30 security, 20 service, 15 visual and two deferred access routes remain unchanged.

## Review deltas

Review each link from its immediate parent. Test counts in the last column refer to the **combined** source. Later commits may extend the same tests. All Python, browser and Worker test files in the table await native execution.

| Branch and exact commit | Feature IDs | Behavior | Focused tests |
| --- | --- | --- | --- |
| `astra/calendar-feed-boundaries` [cad3b0ede9bc61b366bc6bb60aa9f6ff7af93be0](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/96a3bd2ed602984de83adecaac7e1c5b64d6df2d...cad3b0ede9bc61b366bc6bb60aa9f6ff7af93be0) | YEL-INTEL-005 YEL-TERMINAL-051 YEL-TERMINAL-048 YEL-MACRO-035 YEL-TERMINAL-059 | Calendar status and eligibility for SEC events, earnings, dividends and macro releases. | `tests/test_calendar_feed_boundaries.cjs` (174)<br>`tests/test_calendar_feed_browser.py` (pending)<br>`tests/browser_dashboard.py` (pending) |
| `astra/filing-events-eligibility` [6178823bc3b0d386a73e86e385e5c63a4bfa5c35](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/cad3b0ede9bc61b366bc6bb60aa9f6ff7af93be0...6178823bc3b0d386a73e86e385e5c63a4bfa5c35) | YEL-INTEL-006 YEL-INTEL-002 YEL-TERMINAL-048 YEL-TERMINAL-051 | One filing-event cutoff in Calendar, the research desk, company news and drawer. | `tests/test_calendar_feed_boundaries.cjs` (174)<br>`tests/test_calendar_feed_browser.py` (pending)<br>`tests/browser_market_views.py` (pending) |
| `astra/note-save-integrity` [d880e8b89d2ca45e37420931a5607b1278f5069e](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/6178823bc3b0d386a73e86e385e5c63a4bfa5c35...d880e8b89d2ca45e37420931a5607b1278f5069e) | YEL-UI-013 | Local note saves protect issuer changes, concurrent edits and storage failures. | `tests/test_research_note_integrity.cjs` (48)<br>`tests/test_research_note_integrity_browser.py` (pending) |
| `astra/transport-receipts` [5e7954440b8d81a134602a34902777962cf137b5](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/d880e8b89d2ca45e37420931a5607b1278f5069e...5e7954440b8d81a134602a34902777962cf137b5) | YEL-ATLAS-001 YEL-ATLAS-003 YEL-ATLAS-008 YEL-ATLAS-009 YEL-ATLAS-010 YEL-ATLAS-030 YEL-ATLAS-033 | Checks position age, particulars, source times and track continuity separately. | `tests/test_transport_receipts.cjs` (205)<br>`tests/test_transport_receipts_browser.py` (pending)<br>`tests/browser_connected.py` (pending) |
| `astra/inspector-provenance` [dbe0d3a766cbc28c58679918205251f90e578d4e](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/5e7954440b8d81a134602a34902777962cf137b5...dbe0d3a766cbc28c58679918205251f90e578d4e) | YEL-UI-022 | Public observations carry units, source receipts and dated method notes into the inspector. | `tests/test_linked_provenance.cjs` (46)<br>`tests/test_linked_provenance_browser.py` (pending) |
| `astra/traffic-response-states` [ca90a69e8c09b732e52642ff00176e654c39c8bb](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/dbe0d3a766cbc28c58679918205251f90e578d4e...ca90a69e8c09b732e52642ff00176e654c39c8bb) | YEL-ATLAS-001 YEL-ATLAS-002 YEL-ATLAS-008 YEL-ATLAS-033 | Browser and Worker expire positions at five minutes. Response states distinguish no coverage, malformed data, failure and quota holds. | `tests/test_transport_receipts.cjs` (205)<br>`tests/test_transport_receipts_browser.py` (pending)<br>`tests/test_connected.mjs` (pending) |
| `astra/news-source-time` [f9c74188b65d45e092ae4e9dddb9b266118911e3](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/ca90a69e8c09b732e52642ff00176e654c39c8bb...f9c74188b65d45e092ae4e9dddb9b266118911e3) | YEL-INTEL-001 YEL-INTEL-002 | Newsroom and company views filter publication time, attribution, source expiry and malformed feed records. | `tests/browser_market_views.py` (pending)<br>`tests/test_news_source_time.cjs` (100) |
| `astra/inspector-source-cutoff` [723723651a86638ca5717a6d2822bc3f3692c5f5](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/f9c74188b65d45e092ae4e9dddb9b266118911e3...723723651a86638ca5717a6d2822bc3f3692c5f5) | YEL-UI-022 YEL-MACRO-015 YEL-MACRO-029 YEL-UI-027 | The ACS five-year release requires a January 29, 2026 or later record and cutoff. Macro separates the current edition from SEC history. | `tests/test_linked_provenance.cjs` (46)<br>`tests/test_linked_provenance_browser.py` (pending)<br>`tests/test_public_series_integrity.cjs` (180)<br>`tests/test_public_series_integrity_browser.py` (pending) |
| `astra/ttm-income-receipts` [025068985fa02ad9040552c06250544cb77e36ee](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/723723651a86638ca5717a6d2822bc3f3692c5f5...025068985fa02ad9040552c06250544cb77e36ee) | YEL-TERMINAL-017 | Trailing flows use annual plus current YTD less comparative YTD from the same interim filing. Period starts, units, issuer and receipt checks gate each metric. | `tests/test_period_bridge.cjs` (219)<br>`tests/browser_period_bridge.py` (pending)<br>`tests/test_filing_view.py` (pending) |
| `astra/issuer-business-evidence` [86ddb88a20a0ca2242b5e7eb2fabac24c41801fb](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/025068985fa02ad9040552c06250544cb77e36ee...86ddb88a20a0ca2242b5e7eb2fabac24c41801fb) | YEL-TERMINAL-001 YEL-TERMINAL-002 YEL-TERMINAL-050 | Dated descriptions for seven SEC issuers and linked annual filings. Selected issuer and saved price rules survive switching and failed writes. | `tests/test_issuer_business_evidence.cjs` (89)<br>`tests/test_issuer_business_browser.py` (pending)<br>`tests/test_price_notifications.cjs` (108) |
| `astra/analyst-range-review` [403f63e76c8bef5f4d59779dce0e5ca273c0f86f](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/86ddb88a20a0ca2242b5e7eb2fabac24c41801fb...403f63e76c8bef5f4d59779dce0e5ca273c0f86f) | YEL-TERMINAL-052 YEL-EQUITY-013 | Validated annual FMP estimate ranges and coverage counts share filters and workbook units. Unknown currency retains counts only. | `tests/test_analyst_range_review.cjs` (50)<br>`tests/test_analyst_range_browser.py` (pending) |
| `astra/uk-record-eligibility` [5530a505acc399175246ebac8fb7b15c5bfd5dd0](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/403f63e76c8bef5f4d59779dce0e5ca273c0f86f...5530a505acc399175246ebac8fb7b15c5bfd5dd0) | YEL-UI-029 YEL-INTEL-039 YEL-DEALS-030 | Companies House search, legal-form eligibility, deadline checks and partial charge coverage share a bounded response. | `tests/test_uk_record_eligibility.cjs` (60)<br>`tests/test_uk_record_eligibility_browser.py` (pending) |
| `astra/trade-direction-review` [e08ee52be3f0d5c340d28043cef316a9f4d103ea](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/5530a505acc399175246ebac8fb7b15c5bfd5dd0...e08ee52be3f0d5c340d28043cef316a9f4d103ea) | YEL-ATLAS-020 YEL-MACRO-065 | National WDI totals are distinct from country pairs. Dated partner shares and mirror differences require matching evidence. | `tests/test_trade_direction_review.cjs` (40)<br>`tests/test_trade_direction_browser.py` (pending) |

## Verification on this commit

- Re-read 219 candidate files for this check. The first 216 included all 43 changed files. The three additional inputs are the public relationship examples under `docs/blueprint/examples/`. All 21 template code slots resolved. The dashboard assembled from 29 JavaScript sources parsed in a separate V8 runtime. This checks script syntax, leaving report generation and rendering unverified.
- The developer compatibility replay executed 160 CommonJS files with 12,591 counted assertions, including the nine SEC filing-link cases and their 31 assertions. Nine files used additional compatibility helpers for bounded URL fixtures, CommonJS imports, a JSON response, awaited async test completion or SHA-256 receipts. The digest helper matched the empty, abc and two-block standard vectors. Node and browser APIs must be tested natively. No result here substitutes for native regression or independent end-to-end acceptance.
- Independent Microsoft review reproduced **7,426,194,552** common shares measured October 22, 2026, in the [October 28 filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) for September 30. At the report's exclusive October 28 cutoff the filing was withheld. On October 29 the share source rendered. Missing and wrong-issuer links, alternative quarterly evidence and issuer changes were checked separately. The reader verified the reporting segment change using the [10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm).
- Independent readers executed the actual trailing-flow calculation using records assembled from primary financial statements. Microsoft used annual 0001193125-26-323660 and interim 0001193125-26-436133. Trailing operating cash of 195,878 less PP&E outlay of 135,921 yielded 59,957 USD million. Apple used 0000320193-25-000079 and 0000320193-26-000020. At FY26 Q3 revenue was 466,823, net income 128,930 and operating cash 146,724 less PP&E 10,041 yielded 136,683 USD million. The test records lacked a separate published trailing reconciliation. Importer and live-data checks remain open.
- Independent UK review verified numeric charge numbers, null flags, rejection of duplicate numbers and future dates, public company lookup and private-form eligibility. The analyst review verified signed EPS, invalid ranges, missing currency, issuer mismatch and future retrieval on bounded inputs. These reviews did not request licensed services.
- [#132 comment 7882280342](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7882280342) reports a remaining usability issue with Economy selection under Desk. Address it before sign-off. Preserve Back and Forward publication state.

## Remaining release gates

- The executor reports the selected cloud instance unavailable. Run the full Python, audits, native JS, Worker and report checks after reconnection. Check desktop widths 1280, 1440, 1920, 2560 and 3440 plus mobile, with real mouse and keyboard focus, browser history, privacy and failure states. Independently verify feature-specific requirements for all rows at that exact final SHA.
- #322 run [50579379089](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089) failed during artifact upload. At 07:04 UTC the API returned 367 unexpired artifacts, including 336 synthetic interface previews totaling 2,253,577,383 bytes. The earliest listed synthetic preview expiry is 2026-12-26 02:41:13 UTC. The older SEC archive 17315314848 has an earlier listed expiry at 2026-12-20 15:12:28 UTC. Preserve release evidence. Verify free headroom before any upload job. Do not change retention, billing, permissions or workflows.
- Main is `1404e8518814e44c7eace4f42d16ac24e991f2b6`. The latest confirmed Worker promotion remains [50521417680](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50521417680) for `f7f214ae54b293cbedc5ee070a38e3bd161b339c`, following stage 50520974719. Verify the current production version, bindings, rollback package, checksums and source rights before owner review. Preserve the existing isolated Graphite stage and promotion procedure and the smoke tests recorded below. No stage, merge, publication or production change is authorized by these results.

<details>
<summary>Developer V8 replay by file on e08ee52be3f0d5c340d28043cef316a9f4d103ea</summary>

| Test file | Assertions | Registered node:test cases |
| --- | ---: | ---: |
| `tests/test_action_review.cjs` | 53 | 6 |
| `tests/test_activity_validation.cjs` | 8 | — |
| `tests/test_agriculture.cjs` | 34 | — |
| `tests/test_air_activity.cjs` | 8 | — |
| `tests/test_analyst_range_review.cjs` | 50 | — |
| `tests/test_annual_cash_checks.cjs` | 41 | — |
| `tests/test_annual_cash_guard.cjs` | 41 | 4 |
| `tests/test_annual_diagnostics.cjs` | 11 | — |
| `tests/test_annual_factors_view.cjs` | 12 | — |
| `tests/test_annual_receipts.cjs` | 12 | — |
| `tests/test_area_anomalies.cjs` | 7 | — |
| `tests/test_asset_register.cjs` | 12 | — |
| `tests/test_atlas_observations.cjs` | 3988 | — |
| `tests/test_auditor_history.cjs` | 26 | — |
| `tests/test_bond_math.cjs` | 21 | — |
| `tests/test_brain_decision.cjs` | 24 | — |
| `tests/test_bulk_match.cjs` | 13 | — |
| `tests/test_calendar_feed_boundaries.cjs` | 174 | — |
| `tests/test_climate_ensembles.cjs` | 6 | — |
| `tests/test_command_directory.cjs` | 50 | — |
| `tests/test_commodity_codes.cjs` | 14 | — |
| `tests/test_constituent_review.cjs` | 16 | — |
| `tests/test_contract_comparison.cjs` | 26 | — |
| `tests/test_contract_scope.cjs` | 35 | — |
| `tests/test_corridor_activity.cjs` | 7 | — |
| `tests/test_country_cycle.cjs` | 17 | — |
| `tests/test_country_fundamentals.cjs` | 12 | — |
| `tests/test_country_receipts.cjs` | 20 | 2 |
| `tests/test_coverage_desk.cjs` | 65 | 3 |
| `tests/test_credit_review.cjs` | 12 | — |
| `tests/test_crop_trade.cjs` | 208 | — |
| `tests/test_curve_moves.cjs` | 61 | 5 |
| `tests/test_customs_districts.cjs` | 19 | — |
| `tests/test_daily_desk.cjs` | 166 | — |
| `tests/test_dated_macro_comparisons.cjs` | 76 | — |
| `tests/test_deal_directory.cjs` | 22 | — |
| `tests/test_deal_models.cjs` | 32 | — |
| `tests/test_debt_directory.cjs` | 14 | — |
| `tests/test_decision_report.cjs` | 15 | — |
| `tests/test_derivative_contracts.cjs` | 49 | — |
| `tests/test_desk_navigation.cjs` | 155 | — |
| `tests/test_desktop_weight_coverage.cjs` | 60 | — |
| `tests/test_digital_liquidity.cjs` | 8 | — |
| `tests/test_digital_supply.cjs` | 8 | — |
| `tests/test_disclosure_events.cjs` | 377 | — |
| `tests/test_disclosure_pairs.cjs` | 10 | — |
| `tests/test_earth_catalog.cjs` | 9 | — |
| `tests/test_economic_accounts.cjs` | 16 | — |
| `tests/test_energy_assets.cjs` | 12 | — |
| `tests/test_entity_crosswalk.cjs` | 34 | — |
| `tests/test_eps_share_bridge.cjs` | 23 | — |
| `tests/test_evidence_lab.cjs` | 14 | — |
| `tests/test_evidence_tables.cjs` | 59 | 4 |
| `tests/test_exposure_preview.cjs` | 49 | 4 |
| `tests/test_filed_comparison.cjs` | 187 | — |
| `tests/test_filing_clock.cjs` | 20 | — |
| `tests/test_filing_digest.cjs` | 72 | — |
| `tests/test_filing_monitor.cjs` | 7 | — |
| `tests/test_filing_notes.cjs` | 113 | — |
| `tests/test_financial_packet_identity.cjs` | 31 | 2 |
| `tests/test_fisheries.cjs` | 9 | — |
| `tests/test_flight_budget.cjs` | 16 | 2 |
| `tests/test_flight_reports.cjs` | 7 | — |
| `tests/test_forecast_review.cjs` | 17 | — |
| `tests/test_forecast_score.cjs` | 56 | — |
| `tests/test_fund_disclosures.cjs` | 18 | — |
| `tests/test_fund_operations.cjs` | 14 | — |
| `tests/test_futures_curve.cjs` | 118 | — |
| `tests/test_generation_mix.cjs` | 7 | — |
| `tests/test_global_releases.cjs` | 45 | — |
| `tests/test_gp_public_curve.cjs` | 17 | 3 |
| `tests/test_grant_review.cjs` | 17 | — |
| `tests/test_graphite_plots.cjs` | 14 | — |
| `tests/test_grid_intervals.cjs` | 13 | — |
| `tests/test_hedge_candidates.cjs` | 14 | — |
| `tests/test_identifier_desk.cjs` | 17 | — |
| `tests/test_innovation_records.cjs` | 6 | — |
| `tests/test_interest_timeline.cjs` | 12 | — |
| `tests/test_intraday_sample.cjs` | 18 | — |
| `tests/test_issuer_accounts.cjs` | 121 | 8 |
| `tests/test_issuer_business_evidence.cjs` | 89 | — |
| `tests/test_issuer_directory.cjs` | 16 | — |
| `tests/test_issuer_disclosures.cjs` | 28 | — |
| `tests/test_issuer_journal.cjs` | 50 | — |
| `tests/test_issuer_roles.cjs` | 15 | — |
| `tests/test_labor_vintages.cjs` | 12 | — |
| `tests/test_linked_provenance.cjs` | 46 | — |
| `tests/test_listing_reader.cjs` | 9 | — |
| `tests/test_macro_evidence.cjs` | 33 | — |
| `tests/test_market_activity.cjs` | 22 | — |
| `tests/test_market_views.cjs` | 13 | — |
| `tests/test_model_suite_js.cjs` | 45 | — |
| `tests/test_nass_yields.cjs` | 2039 | — |
| `tests/test_news_source_time.cjs` | 100 | — |
| `tests/test_ntrs_citations.cjs` | 59 | — |
| `tests/test_operating_screens.cjs` | 22 | — |
| `tests/test_option_risk.cjs` | 25 | — |
| `tests/test_owner_pairs.cjs` | 7 | — |
| `tests/test_ownership_events.cjs` | 13 | — |
| `tests/test_panel_dock.cjs` | 28 | — |
| `tests/test_passage_review.cjs` | 28 | — |
| `tests/test_period_bridge.cjs` | 219 | — |
| `tests/test_policy_decisions.cjs` | 297 | — |
| `tests/test_policy_series.cjs` | 8 | — |
| `tests/test_port_activity.cjs` | 8 | — |
| `tests/test_port_distance.cjs` | 46 | 4 |
| `tests/test_portfolio_reports.cjs` | 15 | — |
| `tests/test_portfolio_risk.cjs` | 152 | — |
| `tests/test_position_reports.cjs` | 14 | — |
| `tests/test_power_continuity.cjs` | 35 | — |
| `tests/test_price_notifications.cjs` | 108 | — |
| `tests/test_price_window.cjs` | 15 | — |
| `tests/test_private_sync.cjs` | 5 | — |
| `tests/test_project_records.cjs` | 6 | — |
| `tests/test_provider_status_summary.cjs` | 40 | — |
| `tests/test_proxy_review.cjs` | 28 | — |
| `tests/test_public_awards.cjs` | 10 | — |
| `tests/test_public_filing_desk.cjs` | 104 | — |
| `tests/test_public_health.cjs` | 9 | — |
| `tests/test_public_series_integrity.cjs` | 180 | — |
| `tests/test_publication_trends.cjs` | 14 | — |
| `tests/test_published_cohort.cjs` | 10 | — |
| `tests/test_published_markets.cjs` | 29 | — |
| `tests/test_regulator_notices.cjs` | 23 | — |
| `tests/test_release_analysis.cjs` | 27 | — |
| `tests/test_research_checks.cjs` | 93 | 7 |
| `tests/test_research_note_integrity.cjs` | 48 | — |
| `tests/test_research_screen.cjs` | 36 | — |
| `tests/test_review_graph.cjs` | 56 | 5 |
| `tests/test_rolling_risk.cjs` | 16 | — |
| `tests/test_saved_universe.cjs` | 14 | — |
| `tests/test_scan_js.cjs` | 23 | — |
| `tests/test_sec_compare.cjs` | 24 | — |
| `tests/test_sec_contract.cjs` | 16 | — |
| `tests/test_sensor_notice.cjs` | 35 | — |
| `tests/test_service_extracts.cjs` | 11 | — |
| `tests/test_site_directory.cjs` | 9 | — |
| `tests/test_snapshot_watch.cjs` | 14 | — |
| `tests/test_source_spread.cjs` | 26 | — |
| `tests/test_statement_outflows.cjs` | 59 | 6 |
| `tests/test_surface_observations.cjs` | 20 | — |
| `tests/test_terminal_filing_links.cjs` | 31 | 9 |
| `tests/test_terminal_math.cjs` | 33 | — |
| `tests/test_trade_balance.cjs` | 18 | — |
| `tests/test_trade_baseline.cjs` | 26 | — |
| `tests/test_trade_direction_review.cjs` | 40 | — |
| `tests/test_trade_edges.cjs` | 11 | — |
| `tests/test_trade_exposure.cjs` | 19 | — |
| `tests/test_transport_costs.cjs` | 6 | — |
| `tests/test_transport_intensity.cjs` | 6 | — |
| `tests/test_transport_receipts.cjs` | 205 | — |
| `tests/test_treasury_spread.cjs` | 15 | — |
| `tests/test_uk_record_eligibility.cjs` | 60 | — |
| `tests/test_uk_screen.cjs` | 32 | — |
| `tests/test_valuation_js.cjs` | 48 | — |
| `tests/test_vault_merge.cjs` | 4 | — |
| `tests/test_venue_sessions.cjs` | 32 | — |
| `tests/test_workbench_js.cjs` | 18 | — |
| `tests/test_world_compare.cjs` | 74 | — |
| `tests/test_world_updates.cjs` | 15 | — |

</details>

## Archived 05:30 UTC result


**NOT RELEASE READY. Independent acceptance is 0/528 on [96a3bd2ed602984de83adecaac7e1c5b64d6df2d](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/96a3bd2ed602984de83adecaac7e1c5b64d6df2d).** [All 528 pending feature IDs](DEC20_FEATURE_EVIDENCE.csv) are present once, in registry order. The 05:30 UTC continuation used the handoff in [#132](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7881177352) and kept the earlier product reviews intact.

## Current source and release state

The current branch is `astra/historical-stage-holdout`. Its Git tree is `99f406038353451e3ecd195eae6f8a589d794bb2`. This is a source reference. No built artifact, digest, stage, browser signoff or production promotion exists for this revision. The last verified production revision remains `f7f214ae54b293cbedc5ee070a38e3bd161b339c` from [promotion 50521417680](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50521417680). Reconfirm the live revision and rollback input independently before a release decision.

- Main is `1404e8518814e44c7eace4f42d16ac24e991f2b6`. [#322](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/322) remains at `e9a55587c68808200bd648db6b0b81179ba0e759`. [#323](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/323) carries only the two release documents. Product branches remain frozen for separate review. The five new branch heads each recorded zero Actions runs.
- The current tree has 1,122 files. There are [20 changes since the preceding successor](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/9310fbc88d7d8d0864183e2f304dbe442211d5bd...96a3bd2ed602984de83adecaac7e1c5b64d6df2d), [39 since #322](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/e9a55587c68808200bd648db6b0b81179ba0e759...96a3bd2ed602984de83adecaac7e1c5b64d6df2d) and [98 since main](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/1404e8518814e44c7eace4f42d16ac24e991f2b6...96a3bd2ed602984de83adecaac7e1c5b64d6df2d). All paths in this batch matched [reservation 7881228282](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7881228282), [7881355567](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7881355567) and [7881434411](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7881434411).
- The registry blob `dd28793db59e4544132e3ae6bf5306061f2a350a` is identical on main, #322 and both successors. All original IDs and names matched. The CSV's successor columns refer to this exact branch. Original candidate fields still refer to #322. The [preceding register](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/f0c58dcde5d78b6493e340efdbfd95a5df7f2cd6/docs/release/DEC20_FEATURE_EVIDENCE.csv) is preserved separately.
- There are 33 IDs with successor changes since #322, including 16 in this batch. 458 rows have a V8 test file reference and 70 lack one. A reference does not certify a feature. File counts repeat across rows. Every successor acceptance remains pending. The existing routes cover 218 standard checks, 243 provider reviews, 30 security reviews, 20 service access checks, 15 visual reviews and two deferred access items.

## Sequential implementation

Each commit includes its predecessor. Compare only its delta for focused review. Continue integrated testing from the last row.

| Branch and exact commit | Feature IDs | Change | Focused file |
| --- | --- | --- | --- |
| `astra/public-series-integrity` [f3d9fa12cd0f099d0094b673fdb453014a10f77d](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/9310fbc88d7d8d0864183e2f304dbe442211d5bd...f3d9fa12cd0f099d0094b673fdb453014a10f77d) | YEL-UI-027, YEL-MACRO-008, YEL-MACRO-009, YEL-MACRO-015, YEL-MACRO-029, YEL-MACRO-032, YEL-MACRO-033, YEL-ATLAS-055 | Shared eligibility checks for public observations and their status in Macro and Connections. Keep EIA table fallback separate. | `tests/test_public_series_integrity.cjs` |
| `astra/usda-soybean-releases` [5f42a75decae5e1dd42b9259bf0c92290be36c0c](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/f3d9fa12cd0f099d0094b673fdb453014a10f77d...5f42a75decae5e1dd42b9259bf0c92290be36c0c) | YEL-MACRO-073, YEL-MACRO-074 | US soybean balances and weekly sales with December wheat and corn editions. | `tests/test_crop_trade.cjs` |
| `astra/settlement-receipts` [718a47f4d6fd061383e8f85d666741d793a2f972](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/5f42a75decae5e1dd42b9259bf0c92290be36c0c...718a47f4d6fd061383e8f85d666741d793a2f972) | YEL-TERMINAL-062, YEL-TERMINAL-063 | Trace eligible futures and cash versions and compare adjacent settlements of the same contract. | `tests/test_futures_curve.cjs` |
| `astra/filing-amendment-records` [be4947b90f8526d386a282a15963c35f411dd923](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/718a47f4d6fd061383e8f85d666741d793a2f972...be4947b90f8526d386a282a15963c35f411dd923) | YEL-INTEL-007, YEL-INTEL-011, YEL-INTEL-013 | Review dated workforce amendments and guard attribution across mixed SEC passages. | `tests/test_disclosure_events.cjs` |
| `astra/historical-stage-holdout` [96a3bd2ed602984de83adecaac7e1c5b64d6df2d](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/be4947b90f8526d386a282a15963c35f411dd923...96a3bd2ed602984de83adecaac7e1c5b64d6df2d) | YEL-INTEL-035 | Historical corn stage validation across 18 states, excluding the target state and season from training. | `tests/test_nass_yields.cjs` |

## Independent checks on this revision

The following results come from separate read-only reviewers using the exact source revision in V8. They establish limited calculation and source evidence. They do not establish end-to-end acceptance or a formal GitHub approval.

- Microsoft reported 7,426,194,552 shares on October 22, 2026 in the [10-Q filed October 28](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) for September 30. The exclusive cutoff excluded the source through October 28 and admitted it on October 29. Quarterly document and share index remained separate. Missing or mismatched share links left only eligible quarterly evidence. Switching issuers and clearing selection removed earlier links.
- The public series and disclosure review passed 19 checks. It excluded malformed dates, future values and an incompatible census vintage. Dated electricity remained distinguishable from a provider response. The GDP comparison returned a one percentage point change and identified the missing 2024 Q4 observation. Ambiguous agency and multi-topic records withheld dates.
- [GoPro's amendment](https://www.sec.gov/Archives/edgar/data/1500435/000162828026078897/gpro-20260407.htm) updated execution timing and scoped the workforce counts. [Yahoo's amendment](https://www.sec.gov/Archives/edgar/data/1011006/000119312509134215/d8ka.htm) added a cost estimate. Four filings retained both primary documents and filing indexes. The summaries cover workforce scope. Detailed charge schedules remain in the original filings. Wider attribution and amendment coverage is pending.
- [WASDE 678](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf) for 2026/27 yielded stocks divided by use of 300/4,614 for soybeans, 748/1,856 for wheat and 1,858/16,155 for corn, all in millions of bushels. All three balance residuals were zero. These are selected editions. For soybeans, the [March 5](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%202-26-26.pdf) and [March 12](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%203-5-26.pdf) FAS publications agreed with the archive. The second week's net sales less shipments and the change in outstanding sales were both −538.6 thousand metric tons. This is historical coverage only.
- Futures fixtures produced four same-contract comparisons across two adjacent session pairs. At a signed settlement of −1 the percentage chain stopped and the held price move of −101 and switch gap of 121 remained traceable. With permission absent, the study returned no settlement data. Contract rights, calendar accuracy and live prices remain unverified.
- The historical corn model matched the separate computation across 18 states and seven stages. The 2024 training edition was fixed before 2025 observations, the state under evaluation was excluded, and outcomes were withheld until [January 12, 2026](https://esmis.nal.usda.gov/sites/default/release-files/795725/cropan26.pdf#page=10). Mean absolute error was 25.377 bushels per harvested acre versus 21.833 for the baseline. Root mean square error was 29.212. The peer range included 90 of 126 comparisons. The seven stages share 18 outcomes. None improved the baseline MAE. This single season provides no basis for a live forecast.

## Developer checks and open gates

Fetched and compared 196 files against this exact commit, including the complete batch, test scripts and input files. The assembled dashboard script parsed across 21 slots and 29 JavaScript modules, with no embedded closing script tag. No browser rendering is implied.

The in-memory V8 runner passed **142 of 151 CommonJS files, 11,169 assertions**, including all 9 SEC filing link cases with 31 assertions. It used in-memory file reads, evaluation contexts and assertion helpers. This pass checked nested values as well as types and included the seven research checks with 93 assertions. Run the real Node suite, Worker checks, Python, build, browser tests and artifact validation on the same revision when available. Independent desktop QA is pending at 1280, 1440, 1920, 2560 and 3440 pixels.

<details>
<summary>Files run and assertions per file</summary>

| File | Assertions |
| --- | ---: |
| `tests/test_action_review.cjs` | 53 |
| `tests/test_activity_validation.cjs` | 8 |
| `tests/test_agriculture.cjs` | 34 |
| `tests/test_air_activity.cjs` | 8 |
| `tests/test_annual_cash_checks.cjs` | 41 |
| `tests/test_annual_cash_guard.cjs` | 41 |
| `tests/test_annual_diagnostics.cjs` | 11 |
| `tests/test_annual_factors_view.cjs` | 12 |
| `tests/test_annual_receipts.cjs` | 12 |
| `tests/test_area_anomalies.cjs` | 7 |
| `tests/test_asset_register.cjs` | 12 |
| `tests/test_atlas_observations.cjs` | 3988 |
| `tests/test_auditor_history.cjs` | 26 |
| `tests/test_bond_math.cjs` | 21 |
| `tests/test_brain_decision.cjs` | 24 |
| `tests/test_bulk_match.cjs` | 13 |
| `tests/test_climate_ensembles.cjs` | 6 |
| `tests/test_command_directory.cjs` | 50 |
| `tests/test_commodity_codes.cjs` | 14 |
| `tests/test_constituent_review.cjs` | 16 |
| `tests/test_corridor_activity.cjs` | 7 |
| `tests/test_country_cycle.cjs` | 17 |
| `tests/test_country_fundamentals.cjs` | 12 |
| `tests/test_country_receipts.cjs` | 20 |
| `tests/test_coverage_desk.cjs` | 65 |
| `tests/test_credit_review.cjs` | 12 |
| `tests/test_crop_trade.cjs` | 208 |
| `tests/test_curve_moves.cjs` | 61 |
| `tests/test_customs_districts.cjs` | 19 |
| `tests/test_daily_desk.cjs` | 166 |
| `tests/test_dated_macro_comparisons.cjs` | 76 |
| `tests/test_deal_directory.cjs` | 22 |
| `tests/test_deal_models.cjs` | 32 |
| `tests/test_debt_directory.cjs` | 14 |
| `tests/test_decision_report.cjs` | 15 |
| `tests/test_derivative_contracts.cjs` | 49 |
| `tests/test_desk_navigation.cjs` | 155 |
| `tests/test_desktop_weight_coverage.cjs` | 60 |
| `tests/test_digital_liquidity.cjs` | 8 |
| `tests/test_digital_supply.cjs` | 8 |
| `tests/test_disclosure_events.cjs` | 377 |
| `tests/test_disclosure_pairs.cjs` | 10 |
| `tests/test_earth_catalog.cjs` | 9 |
| `tests/test_economic_accounts.cjs` | 16 |
| `tests/test_energy_assets.cjs` | 12 |
| `tests/test_entity_crosswalk.cjs` | 34 |
| `tests/test_eps_share_bridge.cjs` | 23 |
| `tests/test_evidence_lab.cjs` | 14 |
| `tests/test_evidence_tables.cjs` | 59 |
| `tests/test_filed_comparison.cjs` | 187 |
| `tests/test_filing_clock.cjs` | 20 |
| `tests/test_filing_digest.cjs` | 72 |
| `tests/test_filing_monitor.cjs` | 7 |
| `tests/test_filing_notes.cjs` | 113 |
| `tests/test_financial_packet_identity.cjs` | 31 |
| `tests/test_fisheries.cjs` | 9 |
| `tests/test_flight_budget.cjs` | 16 |
| `tests/test_flight_reports.cjs` | 7 |
| `tests/test_forecast_review.cjs` | 17 |
| `tests/test_forecast_score.cjs` | 56 |
| `tests/test_fund_disclosures.cjs` | 18 |
| `tests/test_fund_operations.cjs` | 14 |
| `tests/test_futures_curve.cjs` | 118 |
| `tests/test_generation_mix.cjs` | 7 |
| `tests/test_global_releases.cjs` | 45 |
| `tests/test_gp_public_curve.cjs` | 17 |
| `tests/test_graphite_plots.cjs` | 14 |
| `tests/test_grid_intervals.cjs` | 13 |
| `tests/test_hedge_candidates.cjs` | 14 |
| `tests/test_innovation_records.cjs` | 6 |
| `tests/test_interest_timeline.cjs` | 12 |
| `tests/test_intraday_sample.cjs` | 18 |
| `tests/test_issuer_accounts.cjs` | 121 |
| `tests/test_issuer_directory.cjs` | 16 |
| `tests/test_issuer_disclosures.cjs` | 28 |
| `tests/test_issuer_journal.cjs` | 50 |
| `tests/test_issuer_roles.cjs` | 15 |
| `tests/test_labor_vintages.cjs` | 12 |
| `tests/test_listing_reader.cjs` | 9 |
| `tests/test_macro_evidence.cjs` | 33 |
| `tests/test_market_activity.cjs` | 22 |
| `tests/test_model_suite_js.cjs` | 45 |
| `tests/test_nass_yields.cjs` | 2039 |
| `tests/test_ntrs_citations.cjs` | 59 |
| `tests/test_operating_screens.cjs` | 22 |
| `tests/test_option_risk.cjs` | 25 |
| `tests/test_owner_pairs.cjs` | 7 |
| `tests/test_ownership_events.cjs` | 13 |
| `tests/test_panel_dock.cjs` | 28 |
| `tests/test_passage_review.cjs` | 28 |
| `tests/test_period_bridge.cjs` | 20 |
| `tests/test_policy_decisions.cjs` | 297 |
| `tests/test_policy_series.cjs` | 8 |
| `tests/test_port_activity.cjs` | 8 |
| `tests/test_port_distance.cjs` | 46 |
| `tests/test_portfolio_reports.cjs` | 15 |
| `tests/test_portfolio_risk.cjs` | 152 |
| `tests/test_position_reports.cjs` | 14 |
| `tests/test_power_continuity.cjs` | 35 |
| `tests/test_price_notifications.cjs` | 25 |
| `tests/test_price_window.cjs` | 15 |
| `tests/test_project_records.cjs` | 6 |
| `tests/test_provider_status_summary.cjs` | 40 |
| `tests/test_proxy_review.cjs` | 28 |
| `tests/test_public_awards.cjs` | 10 |
| `tests/test_public_filing_desk.cjs` | 104 |
| `tests/test_public_health.cjs` | 9 |
| `tests/test_public_series_integrity.cjs` | 105 |
| `tests/test_publication_trends.cjs` | 14 |
| `tests/test_published_cohort.cjs` | 10 |
| `tests/test_published_markets.cjs` | 29 |
| `tests/test_regulator_notices.cjs` | 23 |
| `tests/test_release_analysis.cjs` | 27 |
| `tests/test_research_checks.cjs` | 93 |
| `tests/test_research_screen.cjs` | 36 |
| `tests/test_rolling_risk.cjs` | 16 |
| `tests/test_saved_universe.cjs` | 14 |
| `tests/test_scan_js.cjs` | 23 |
| `tests/test_sec_compare.cjs` | 24 |
| `tests/test_sec_contract.cjs` | 16 |
| `tests/test_service_extracts.cjs` | 11 |
| `tests/test_site_directory.cjs` | 9 |
| `tests/test_snapshot_watch.cjs` | 14 |
| `tests/test_source_spread.cjs` | 26 |
| `tests/test_statement_outflows.cjs` | 59 |
| `tests/test_surface_observations.cjs` | 20 |
| `tests/test_terminal_filing_links.cjs` | 31 |
| `tests/test_terminal_math.cjs` | 33 |
| `tests/test_trade_balance.cjs` | 18 |
| `tests/test_trade_baseline.cjs` | 26 |
| `tests/test_trade_edges.cjs` | 11 |
| `tests/test_trade_exposure.cjs` | 19 |
| `tests/test_transport_costs.cjs` | 6 |
| `tests/test_transport_intensity.cjs` | 6 |
| `tests/test_treasury_spread.cjs` | 15 |
| `tests/test_uk_screen.cjs` | 32 |
| `tests/test_valuation_js.cjs` | 48 |
| `tests/test_vault_merge.cjs` | 4 |
| `tests/test_venue_sessions.cjs` | 32 |
| `tests/test_workbench_js.cjs` | 18 |
| `tests/test_world_compare.cjs` | 74 |
| `tests/test_world_updates.cjs` | 15 |

</details>

Nine files still require native URL, Web Crypto, request or module support. No result is credited for them.

- `tests/test_contract_comparison.cjs`
- `tests/test_contract_scope.cjs`
- `tests/test_exposure_preview.cjs`
- `tests/test_grant_review.cjs`
- `tests/test_identifier_desk.cjs`
- `tests/test_market_views.cjs`
- `tests/test_private_sync.cjs`
- `tests/test_review_graph.cjs`
- `tests/test_sensor_notice.cjs`

The cloud management service reports running and connected. The selected executor rejected shell commands after a configuration capability lookup failure. The retained diagnostic inventory was empty. Restore the existing executor session without changing grants. The [#322 check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089) still failed at upload with no artifacts from that run. The inventory remained at 367 retained artifacts. The SEC input 17315314848 was still unexpired at the check, with expiry December 20 at 15:12:28 UTC. Protect it and the release records. Confirm available included storage with Operations before opening upload-triggering reviews. Do not rerun the scheduled refresh. No hosted CI, merge, workflow, deployment, access or spending changes occurred in this pass.

Keep all previously recorded source, provider, security and visual restrictions. The manual sequence below remains conditional on new owner decisions. Any changed candidate requires a fresh verification pass.

## Archived 05:30 UTC starting point

The following text describes the earlier register and branches as of their own checks.

**NOT RELEASE READY. Independent feature acceptance on the successor is 0/528.** The [register of 528 pending IDs](DEC20_FEATURE_EVIDENCE.csv) preserves every original entry, earlier branch or PR, test reference and gap. The columns beginning with “Successor” refer to [9310fbc88d7d8d0864183e2f304dbe442211d5bd](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/9310fbc88d7d8d0864183e2f304dbe442211d5bd) on `astra/dated-macro-comparisons`. The earlier candidate columns refer to #322. Neither candidate has been staged or published.

## Source candidate and ownership

The successor is a single chain from #322 `e9a55587c68808200bd648db6b0b81179ba0e759`. Six commits touch 18 distinct IDs, all still pending. All 1,120 paths were enumerated. The [22 changed paths since #322](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/compare/e9a55587c68808200bd648db6b0b81179ba0e759...9310fbc88d7d8d0864183e2f304dbe442211d5bd) are the union of the reservations in [#132](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7880795115), [duration proof](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7880853997), [public status](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7881004595) and [dated Macro comparisons](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7881066189). There are 95 differences from main `1404e8518814e44c7eace4f42d16ac24e991f2b6`. The registry has identical bytes on main, #322 and its successor. All IDs and names matched the successor registry once, in order. No changes to permissions, workflows, costs, secrets, Core calculations, Quant or deployment settings.

| Commit and branch | IDs | Implemented scope |
| --- | --- | --- |
| [e97953966fd80d9e8f729cd43a2f4a5448afd3c7](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/e97953966fd80d9e8f729cd43a2f4a5448afd3c7) · `astra/statement-issuer-boundary` | YEL-TERMINAL-014, YEL-TERMINAL-015, YEL-TERMINAL-016, YEL-TERMINAL-029, YEL-INTEL-015, YEL-UI-025 | Bind annual statements, peer reads, models and filing comparisons to issuer, path and snapshot. |
| [2bf03da1ce809f1da10cc28c1e24d45a6a057280](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/2bf03da1ce809f1da10cc28c1e24d45a6a057280) · `astra/annual-duration-evidence` | YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-029, YEL-INTEL-015 | Require unique retained starts before computing annual revisions or margin changes. Preserve raw receipts. |
| [38bac6f8d248df748fde6e9955369ceb176a8889](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/38bac6f8d248df748fde6e9955369ceb176a8889) · `astra/annual-duration-evidence` | YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-029, YEL-INTEL-015 | Preserve all retained annual starts and identify periods outside the 350–380 day comparison range. |
| [9cc9d70398885962a116b7391279ec0159268398](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/9cc9d70398885962a116b7391279ec0159268398) · `astra/public-annual-notes` | YEL-TERMINAL-005, YEL-TERMINAL-006, YEL-TERMINAL-013, YEL-TERMINAL-026, YEL-TERMINAL-028 | Add cited FY2026 Microsoft and Apple note tables plus issuer-specific principal and compensation receipts when retained. |
| [3e1dbfb8745982a55366091a2904dbb76778ead4](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/3e1dbfb8745982a55366091a2904dbb76778ead4) · `astra/public-health-summary` | YEL-UI-027 | Show saved provider state and in-tab outcomes for existing public Macro and Atlas reads. Show observed delays without private requests. |
| [9310fbc88d7d8d0864183e2f304dbe442211d5bd](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/9310fbc88d7d8d0864183e2f304dbe442211d5bd) · `astra/dated-macro-comparisons` | YEL-MACRO-004, YEL-MACRO-005, YEL-MACRO-006, YEL-MACRO-066 | Compare selected US quarterly GDP and monthly price, payroll and labor periods with explicit gaps and units. |

The branches are stacked. The second and third commits share one branch. Review only the delta from each immediate predecessor. Keep open code PRs unchanged until free Actions artifact headroom is verified. The interface workflow runs when a code PR is opened or updated. No new source PR was opened and no CI was dispatched. #323 tracks Management evidence only. Never merge this ledger as a substitute for code review.

## Successor verification

Fetched the exact successor files back from GitHub. The dashboard's 21 script slots assembled from 29 JavaScript modules, the HTML template and Atlas data parsed together in V8, with no embedded closing script tag. This is a syntax check only. Report generation, artifact validation, staging and Cloudflare checks remain outstanding.

A connector-side V8 harness ran **140 of 150 CommonJS test files with 10,721 passing assertions**. It supplied in-memory file and VM adapters, test and assertion helpers and no optional workbook export. The ten focused files below account for 576 of those assertions. The 9 SEC link cases are included. File coverage is associated with an ID only through an existing named check or a scoped change. A file can cover many IDs. Do not sum repeated references in the CSV. No count of passing individual features follows from these file results. Rerun under native Node with real modules before relying on any result for acceptance.

| File | Assertions |
| --- | ---: |
| `tests/test_financial_packet_identity.cjs` | 31 |
| `tests/test_issuer_accounts.cjs` | 121 |
| `tests/test_terminal_filing_links.cjs` | 31 |
| `tests/test_public_filing_desk.cjs` | 104 |
| `tests/test_sec_compare.cjs` | 24 |
| `tests/test_filing_clock.cjs` | 20 |
| `tests/test_filing_notes.cjs` | 113 |
| `tests/test_flight_budget.cjs` | 16 |
| `tests/test_provider_status_summary.cjs` | 40 |
| `tests/test_dated_macro_comparisons.cjs` | 76 |

<details>
<summary>Other 130 files run on the same revision</summary>

| File | Assertions |
| --- | ---: |
| `tests/test_action_review.cjs` | 53 |
| `tests/test_activity_validation.cjs` | 8 |
| `tests/test_agriculture.cjs` | 34 |
| `tests/test_air_activity.cjs` | 8 |
| `tests/test_annual_cash_checks.cjs` | 41 |
| `tests/test_annual_cash_guard.cjs` | 41 |
| `tests/test_annual_diagnostics.cjs` | 11 |
| `tests/test_annual_factors_view.cjs` | 12 |
| `tests/test_annual_receipts.cjs` | 12 |
| `tests/test_area_anomalies.cjs` | 7 |
| `tests/test_asset_register.cjs` | 12 |
| `tests/test_atlas_observations.cjs` | 3988 |
| `tests/test_auditor_history.cjs` | 26 |
| `tests/test_bond_math.cjs` | 21 |
| `tests/test_brain_decision.cjs` | 24 |
| `tests/test_bulk_match.cjs` | 13 |
| `tests/test_climate_ensembles.cjs` | 6 |
| `tests/test_command_directory.cjs` | 50 |
| `tests/test_commodity_codes.cjs` | 14 |
| `tests/test_constituent_review.cjs` | 16 |
| `tests/test_corridor_activity.cjs` | 7 |
| `tests/test_country_cycle.cjs` | 17 |
| `tests/test_country_fundamentals.cjs` | 12 |
| `tests/test_country_receipts.cjs` | 20 |
| `tests/test_coverage_desk.cjs` | 65 |
| `tests/test_credit_review.cjs` | 12 |
| `tests/test_crop_trade.cjs` | 126 |
| `tests/test_curve_moves.cjs` | 61 |
| `tests/test_customs_districts.cjs` | 19 |
| `tests/test_daily_desk.cjs` | 166 |
| `tests/test_deal_directory.cjs` | 22 |
| `tests/test_deal_models.cjs` | 32 |
| `tests/test_debt_directory.cjs` | 14 |
| `tests/test_decision_report.cjs` | 15 |
| `tests/test_derivative_contracts.cjs` | 49 |
| `tests/test_desk_navigation.cjs` | 155 |
| `tests/test_desktop_weight_coverage.cjs` | 60 |
| `tests/test_digital_liquidity.cjs` | 8 |
| `tests/test_digital_supply.cjs` | 8 |
| `tests/test_disclosure_events.cjs` | 328 |
| `tests/test_disclosure_pairs.cjs` | 10 |
| `tests/test_earth_catalog.cjs` | 9 |
| `tests/test_economic_accounts.cjs` | 16 |
| `tests/test_energy_assets.cjs` | 12 |
| `tests/test_entity_crosswalk.cjs` | 34 |
| `tests/test_eps_share_bridge.cjs` | 23 |
| `tests/test_evidence_lab.cjs` | 14 |
| `tests/test_evidence_tables.cjs` | 59 |
| `tests/test_filed_comparison.cjs` | 187 |
| `tests/test_filing_digest.cjs` | 72 |
| `tests/test_filing_monitor.cjs` | 7 |
| `tests/test_fisheries.cjs` | 9 |
| `tests/test_flight_reports.cjs` | 7 |
| `tests/test_forecast_review.cjs` | 17 |
| `tests/test_forecast_score.cjs` | 56 |
| `tests/test_fund_disclosures.cjs` | 18 |
| `tests/test_fund_operations.cjs` | 14 |
| `tests/test_futures_curve.cjs` | 76 |
| `tests/test_generation_mix.cjs` | 7 |
| `tests/test_global_releases.cjs` | 45 |
| `tests/test_gp_public_curve.cjs` | 17 |
| `tests/test_graphite_plots.cjs` | 14 |
| `tests/test_grid_intervals.cjs` | 13 |
| `tests/test_hedge_candidates.cjs` | 14 |
| `tests/test_innovation_records.cjs` | 6 |
| `tests/test_interest_timeline.cjs` | 12 |
| `tests/test_intraday_sample.cjs` | 18 |
| `tests/test_issuer_directory.cjs` | 16 |
| `tests/test_issuer_disclosures.cjs` | 28 |
| `tests/test_issuer_journal.cjs` | 50 |
| `tests/test_issuer_roles.cjs` | 15 |
| `tests/test_labor_vintages.cjs` | 12 |
| `tests/test_listing_reader.cjs` | 9 |
| `tests/test_macro_evidence.cjs` | 33 |
| `tests/test_market_activity.cjs` | 22 |
| `tests/test_model_suite_js.cjs` | 45 |
| `tests/test_nass_yields.cjs` | 1962 |
| `tests/test_ntrs_citations.cjs` | 59 |
| `tests/test_operating_screens.cjs` | 22 |
| `tests/test_option_risk.cjs` | 25 |
| `tests/test_owner_pairs.cjs` | 7 |
| `tests/test_ownership_events.cjs` | 13 |
| `tests/test_panel_dock.cjs` | 28 |
| `tests/test_passage_review.cjs` | 28 |
| `tests/test_period_bridge.cjs` | 20 |
| `tests/test_policy_decisions.cjs` | 297 |
| `tests/test_policy_series.cjs` | 8 |
| `tests/test_port_activity.cjs` | 8 |
| `tests/test_port_distance.cjs` | 46 |
| `tests/test_portfolio_reports.cjs` | 15 |
| `tests/test_portfolio_risk.cjs` | 152 |
| `tests/test_position_reports.cjs` | 14 |
| `tests/test_power_continuity.cjs` | 35 |
| `tests/test_price_notifications.cjs` | 25 |
| `tests/test_price_window.cjs` | 15 |
| `tests/test_project_records.cjs` | 6 |
| `tests/test_proxy_review.cjs` | 28 |
| `tests/test_public_awards.cjs` | 10 |
| `tests/test_public_health.cjs` | 9 |
| `tests/test_publication_trends.cjs` | 14 |
| `tests/test_published_cohort.cjs` | 10 |
| `tests/test_published_markets.cjs` | 29 |
| `tests/test_regulator_notices.cjs` | 23 |
| `tests/test_release_analysis.cjs` | 27 |
| `tests/test_research_screen.cjs` | 36 |
| `tests/test_rolling_risk.cjs` | 16 |
| `tests/test_saved_universe.cjs` | 14 |
| `tests/test_scan_js.cjs` | 23 |
| `tests/test_sec_contract.cjs` | 16 |
| `tests/test_service_extracts.cjs` | 11 |
| `tests/test_site_directory.cjs` | 9 |
| `tests/test_snapshot_watch.cjs` | 14 |
| `tests/test_source_spread.cjs` | 26 |
| `tests/test_statement_outflows.cjs` | 59 |
| `tests/test_surface_observations.cjs` | 20 |
| `tests/test_terminal_math.cjs` | 33 |
| `tests/test_trade_balance.cjs` | 18 |
| `tests/test_trade_baseline.cjs` | 26 |
| `tests/test_trade_edges.cjs` | 11 |
| `tests/test_trade_exposure.cjs` | 19 |
| `tests/test_transport_costs.cjs` | 6 |
| `tests/test_transport_intensity.cjs` | 6 |
| `tests/test_treasury_spread.cjs` | 15 |
| `tests/test_uk_screen.cjs` | 32 |
| `tests/test_valuation_js.cjs` | 48 |
| `tests/test_vault_merge.cjs` | 4 |
| `tests/test_venue_sessions.cjs` | 32 |
| `tests/test_workbench_js.cjs` | 18 |
| `tests/test_world_compare.cjs` | 74 |
| `tests/test_world_updates.cjs` | 15 |

</details>

The following CommonJS suites require additional runtime facilities such as URL, Web Crypto, local modules or request APIs and were excluded from this run.

- `tests/test_contract_comparison.cjs`
- `tests/test_contract_scope.cjs`
- `tests/test_exposure_preview.cjs`
- `tests/test_grant_review.cjs`
- `tests/test_identifier_desk.cjs`
- `tests/test_market_views.cjs`
- `tests/test_private_sync.cjs`
- `tests/test_research_checks.cjs`
- `tests/test_review_graph.cjs`
- `tests/test_sensor_notice.cjs`

The Python, Worker, Chromium, full build and regression gates remain unrun on this SHA. Run the existing checks unchanged, including `tests/test_research.py`, `tests/test_filing_notes.py`, `tests/test_filing_vintages_browser.py`, `tests/test_public_notes_browser.py`, `tests/test_provider_status_summary_browser.py` and `tests/test_dated_macro_comparisons_browser.py`. Verify all five desktop widths 1280, 1440, 1920, 2560 and 3440. A skipped test does not count. Preserve the independent review boundary and obtain feature-specific evidence on the exact revision.

## Independent review and outstanding evidence

- Independent review of the issuer and revision boundary found a mismatch between retained durations and comparable dates. Commit `38bac6f` retains all unambiguous starts accepted by annual metrics and identifies periods outside 350–380 inclusive days. Re-review confirmed that both dates must match for margins. An independent V8 reviewer also tested exact successor comparisons with synthetic receipts, including missing starts, malformed tags and identity errors. The SQL path and legacy reports still require execution.
- Independent source checks matched [Microsoft's 10-Q index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) and [cover](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm). The October 22, 2026 share count of 7,426,194,552 belongs to accession 0001193125-26-436133 for September 30, filed October 28. The exclusive filing filter admits it on October 29. Test the browser with and without quarterly details, missing links and an issuer switch.
- Two independent readers matched all values, units, dates, axes and totals in the [packaged annual tables](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/9310fbc88d7d8d0864183e2f304dbe442211d5bd/research/annual_disclosures.json) to the [two 10-Ks](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/9310fbc88d7d8d0864183e2f304dbe442211d5bd/docs/release/ANNUAL_NOTES.md) at `9cc9d70`. The same blob is in this successor. Arrays use FY2026, FY2025, FY2024 in that order. Debt uses FY2027 to FY2031 then thereafter. Coverage outside the sample, amendments, unavailable source contexts and retained raw-file collisions remain separate.
- Independent inspection of public receipts found no private diagnostics or new fetches in `3e1dbfb`. The data panel keeps the last public request in this tab for each feed. A quota result shows the existing wait, including the conservative fallback when the header is missing. Test this on the actual page. Nothing here validates credentials or newly authorizes data display.
- Independent checks of historical [BEA real GDP](https://www.bea.gov/news/2025/gross-domestic-product-2nd-quarter-2025-second-estimate-and-corporate-profits-preliminary) and [BLS CPI-U](https://www.bls.gov/news.release/archives/cpi_01132026.htm) support +3.8 percentage points and −0.068 index points respectively. The dated US releases are regression inputs. A separate reviewer executed 19 additional V8 checks with zero failures on this successor for malformed periods, gaps, units and period arithmetic. They are outside the file total. Source refresh time cannot determine an historical release vintage.

## Recovery and release gates

GitHub run [50579379089](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089) for #322 failed at preview upload. That run created zero artifacts. The account quota is unavailable through this connector. The repository inventory showed 367 retained artifacts, none marked expired. Of these, 336 synthetic preview archives total 2,253,577,383 bytes. Their earliest listed expiry is December 26 at 02:41:13 UTC. Inventory size is not a billing balance. Preserve QA evidence, rollback inputs and the SEC archive. GitHub's 6–12 hour recalculation window does not guarantee restored capacity. Check available included storage with Operations before more upload jobs. Do not rerun the unchanged failed upload or the scheduled SEC refresh.

The selected cloud instance reported running but the executor failed its capability lookup and rejected shell commands. A working connection to the existing checkout is needed for a native build, the independent browser matrix, full regression and artifact checks. Keep authentication and provider grants unchanged. Create focused reviews on these branch deltas when capacity is confirmed. A combined checkout SHA different from the source candidate requires separate evidence. Freeze the final verified artifact digest and actual rollback revision before requesting an owner decision. No merge or deployment is authorized. Verify the current Worker revision again before using the historical target. The earlier release plan and all unresolved license, source, security and visual decisions below still apply.

---

## Historical evidence for #322 and predecessors

**NOT RELEASE READY.** Independent acceptance of complete features on this candidate stands at **0/528**. [The 528 pending feature IDs](DEC20_FEATURE_EVIDENCE.csv) include existing working features that still need independent verification. The partial scopes below have separate review evidence. No approval, stage, promotion or change to the permanent registry follows from this record.

## Revisions

| State | Exact revision | Evidence |
| --- | --- | --- |
| Last verified stage and original Worker | [`f7f214ae54b293cbedc5ee070a38e3bd161b339c`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/f7f214ae54b293cbedc5ee070a38e3bd161b339c) | Stage [50520974719](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50520974719), promotion [50521417680](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50521417680), indicators [50521639349](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50521639349). Includes changes through #268. A current direct check of the production manifest was unavailable in this session. |
| Main at capture | [`1404e8518814e44c7eace4f42d16ac24e991f2b6`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/1404e8518814e44c7eace4f42d16ac24e991f2b6) | Includes #296–302 via #305, [50545261992](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50545261992). No release of this revision was established. |
| Prior isolated draft #318 | [`765b49f5092747c00662c5de15523d63ef5b363c`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/765b49f5092747c00662c5de15523d63ef5b363c) | 14 source PRs. [50554102972](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50554102972) |
| Combined draft #322 | [`e9a55587c68808200bd648db6b0b81179ba0e759`](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/e9a55587c68808200bd648db6b0b81179ba0e759) | 22 source PRs, 60 distinct IDs in scope. [50579379089](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089). Tests passed. Run failed saving previews. No stage or production promotion. |

Keep both integration drafts separate from the source PRs. #322 differs from #318 on 47 paths and from main on 83 paths. All 1,109 tracked files match the expected union of the 22 source heads. Compared with the [preceding draft](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/2a60fc838f54f28a32ae4b777e2275d84f378dac), 15 paths changed. The [pinned source archive](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/archive/e9a55587c68808200bd648db6b0b81179ba0e759.zip) requires repository access. GitHub returned zero artifacts for this run. There is no deployable site artifact for this candidate.

## Reading the register

Each ID appears once. The [permanent registry](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/blueprint/FEATURE_REGISTRY.csv), [source coverage](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/blueprint/FEATURE_SOURCE_COVERAGE.csv), [sprint matrix](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/blueprint/SPRINT_FEATURE_MATRIX.csv), [reconciliation](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/blueprint/FEATURE_RECONCILIATION.csv), [desktop supplement](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/blueprint/DEC19_DESKTOP_EVIDENCE.csv) and [V8 controls](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/design/V8_COVERAGE.csv) agree on the 528 IDs. The CSV preserves earlier scope and PR references separately from follow-up changes. The branch columns identify source PRs, excluding integration drafts. Stage and live flags concern the candidate only. The two scoped review columns cover the 60 IDs with implementation changes. Blank cells in those columns indicate an ID outside this batch.

The Additional acceptance references column locates 654 proposal rows in [the candidate blueprint](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/tree/e9a55587c68808200bd648db6b0b81179ba0e759/docs/blueprint) by filename and line number. It covers the 13 approved proposal maps (537 entries), both NASA maps (31), the final acquisition map (33) and V02_EXPANSION.md (53). Some proposals apply to several permanent IDs. Each of the 669 references was checked against its source line across 302 distinct IDs. Blank cells leave the baseline module and common acceptance criteria in force. References identify required scope only. They grant no provider rights and confer no acceptance.

The Dec 19 inventory recorded 31 implemented, 340 partial, 12 offline, 125 open PR and 20 missing entries. The 125 entered main via #260. All 20 historical gaps have subsequent limited work. Four Exposure entries have opt-in review surfaces, fourteen security entries have browser-only controls and two deferred entries have offline examples. The dated categories stay intact. Read the later columns before starting any replacement.

The gate breakdown is 218 standard, 243 provider review, 20 service access, 30 security review, 15 visual review and two deferred access. For each row, use the control context and interaction as a starting point. Verify the entire module specification including permissions, source, publication cutoff, calculations, stale or malformed inputs, failure recovery and cross-module state. Record independent evidence against the exact reviewed commit.

Of the 60 distinct IDs covered by the open implementation PRs, 49 have standard, nine provider and two security gates. The remaining 468 retain their prior implementation evidence. All 528 still require independent full-feature verification against one exact candidate.

## Combined developer checks

**Run failed after the test steps.** GitHub rejected the Save interface previews upload because artifact storage was full. No preview was saved. All application check steps passed. GitHub reports a 6–12 hour interval for recalculating storage. Keep the current evidence and wait for verified free capacity. Recheck the head, base, job and zero-cost limits before a separately authorized retry of the same check. Do not substitute earlier previews or drop the upload requirement.

* Python discovery ran 801 tests. Two explicit follow-up steps ran 12 and 5 tests. These can overlap discovery.
* 159 JavaScript and Worker test files ran. SEC filing link tests passed 9/9. Both the registry and source coverage checks returned 528.
* CI recorded 190/190 selected browser log entries across 38 checks at 1280, 1440, 1920, 2560 and 3440. They cover the original integration and subsequent changes. Extra 1440 runs exercised an absent quarterly index and a filing-day cutoff. Existing repository checks stayed enabled.
* Each row has at least one test filename matched to the run log. A test can serve several IDs. Matching a file confirms execution at file level only. It cannot establish that every assertion or endpoint required for that row was exercised. The GitHub job built its pull request checkout `6ba45c17b787541591e0cda5af0ca020de742f35`. Compared every path, blob ID, type and file mode with the head. All 1,109 tracked files matched. Generated build metadata records the checkout SHA. An independent browser rerun in the selected cloud shell was unavailable. The GitHub job also ran the existing mobile checks. Review the [Chromium job log](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50579379089/job/156068887425) separately from the fixture previews.

A separate read-only reviewer inspected the final job log. The SEC link, amended statement, Item 2.05, workforce, USDA stage and DCF checks passed in the recorded job. The only failed step was preview storage. The subsequent Python cleanup was skipped. This is an independent review of recorded browser evidence. A new browser execution on the candidate SHA still needs a working executor. The original source PRs have 22 successful interface runs and no formal GitHub approvals at capture. The previous #318 draft also has a passing check. The evidence-only #323 paths do not trigger that workflow.

## Combined candidate verification

Reviewers used the files at `e9a55587c68808200bd648db6b0b81179ba0e759`. The comparisons below cover specific behaviors. They do not constitute acceptance of entire registry entries. A separate release decision is required.

### Filing dates and issuer changes

**YEL-TERMINAL-027, #319.** A separate reviewer replayed all nine filing-link cases against this revision in V8 and checked the [SEC index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) and [Microsoft 10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm). The September 30, 2026 quarter has a point-in-time disclosure of 7,426,194,552 shares as of October 22. It was filed October 28. The SEC-only snapshot selects strictly earlier filings, so October 28 excludes this record and October 29 includes it. A missing quarterly filing leaves the share link available. An unrelated quarterly link cannot substitute for a missing share link. Changing or clearing the issuer removes the old source. EPS uses a separate weighted average.

**YEL-INTEL-011, #303.** Open a company in Models, then Extended research → Published SEC evidence → Workforce disclosures. The all-issuer choice exposes eight historical 8-K observations with index and primary links without a file. A reviewer checked all eight issuers against the SEC and exercised their filing-date cutoffs again on the combined head. Two complete submissions, [Pacific Biosciences](https://www.sec.gov/Archives/edgar/data/1299130/000129913026000117/0001299130-26-000117-index.htm) and [Blaize](https://www.sec.gov/Archives/edgar/data/1871638/000187163826000057/0001871638-26-000057-index.htm), returned Items 2.05 and 5.02, and Item 2.05 respectively. Both rejected the prior day and an unrelated issuer. The private reader uses an inclusive filed-through date. The public view uses the report's strict earlier-than rule. Exit costs alone are insufficient to assert layoffs. The earlier [duplicate-heading failure](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50576769549) was corrected. Complete employer coverage and amendment resolution remain open.

**YEL-TERMINAL-029, YEL-INTEL-015, YEL-TERMINAL-018 and YEL-TERMINAL-019, #328.** A separate review matched the [Massimo FY2024 10-K](https://www.sec.gov/Archives/edgar/data/1952853/000164117225000763/form10-k.htm) and [10-K/A](https://www.sec.gov/Archives/edgar/data/1952853/000164117225011711/form10-ka.htm). Revenue changed from USD 111,209,142 to 109,325,742. Growth moved by −1.6372 percentage points. Gross, operating and net margins moved by −1.1908, −1.5065 and −1.2247 points respectively. The comparison orders by filing date and withholds deltas on conflicts. A changed observation alone cannot establish a restatement. Test packets use historical amounts with normalized tags. Legacy receipts can omit an issuer identifier and depend on the issuer-specific same-origin path. Conflicting identifiers are rejected. An edition absent from both packets cannot be recovered by this comparison.

### Cash flow and sensitivity

**YEL-DEALS-001 and YEL-DEALS-012, #327.** The [Microsoft FY2026 10-K](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) supplied the historical statement replay, including USD 331,839 million in sales. The forecast is illustrative. The explicit bridge uses 5% annual sales growth, 20% operating margin, 25% operating tax, depreciation and capex at 3% and 4% of sales and 10% of incremental sales for working capital. Year-one FCFF was USD 47,121.138 million. A 10% discount rate and 2% perpetual growth produced an illustrative enterprise value of USD 649,020.477 million. Browser and Excel checks compared 25 cells, including missing inputs, edits and restoration. The [initial fixture](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50577142457) lacked a SIC classification. The corrected replay uses the submissions importer.

At 5% less two points versus 2% plus one point, equal rates used to leave a floating-point residual and an enormous value. That cell now stays blank. [Independent review](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7880138385) then detected a valid 1% discount rate missing from the grid. Subtracting two points from 3% gave 0.009999999999999998. The correction normalizes one representable step at the floor. The prior head `adfda9a0456c81d34c3d6fd677115140dcc9abe6` failed 80 of 14,650 cells in a separate sweep. The combined draft passed all 14,650, including 236 valid cases at 1%. Two cash-flow modes used integer basis-point inputs, five discount-rate offsets and five growth offsets per grid. The independent combined-head review also checked both modes with a 3% base rate and 1% terminal growth. Each produced 21 valid and four excluded cells. True below-floor rates stayed invalid.

### USDA stage observations

**YEL-INTEL-035, #306.** In Macro, choose Crop progress by stage in the corn panel. The [six NASS reports](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/docs/AGRICULTURE.md) cover May, July and September in 2024 and 2025. Checked all 1,008 state fields against 14 printed tables, omitting the national aggregate. The four columns are prior year, previous week, reported week and five-year average. The [May 19, 2025 page](https://esmis.nal.usda.gov/sites/default/release-files/8336h188j/np1957469/3f464260s/prog2025.pdf#page=1) resolves a disagreement from flattened PDF headings. Iowa planted percentages in that order are 75, 76, 91 and 85. Independent checks reproduced 14 observations per covered state, 11 through September 14, 2025 and 14 through the next day. The report builder also strips future bulletin links. This archive does not establish a current feed, satellite coverage or predictive validity.

### Additional exact-head calculation checks

The separate V8 harness loaded candidate code with in-memory file and test adapters. It replayed 31 assertions in nine share-link cases, 121 assertions in eight issuer-account cases, 41 cash checks, 60 score checks, 328 disclosure assertions, 24 submission checks, 71 public comparison checks, 33 Massimo statement checks and 1,962 checks of the corn archive and calculations. The Apple and Microsoft illustrative workbooks each passed 106 further checks. Counts overlap CI and are not additive measures of feature acceptance.

**YEL-TERMINAL-037, 038, 039, 040, 042, 043 and 044, #320. YEL-RISK-003, 004, 007, 008, 009 and 013, #316.** Used the Federal Reserve Board's historical [USD per GBP](https://www.federalreserve.gov/releases/h10/hist/dat00_uk.htm) and [JPY per USD](https://www.federalreserve.gov/releases/h10/hist/dat00_ja.htm) tables. Inverted the latter to USD per JPY. From April 1 through December 11, 2026, 183 weekday records included seven joint ND dates, leaving 176 pairs and 175 observed intervals. No forward fills. These are dated FX observations for arithmetic checks only. They provide neither intraday ranges nor exchange-traded equity coverage.

* Matched 3,520 results including warm-up blanks from ten studies on two series. Used 14 observations for rolling indicators, 12/26/9 MACD and 252 per year for log volatility. Another 16 alignment and minimum-count cases included missing benchmark dates. The complete sample had 0.499026 log-return correlation. Dropping an interior date removed both adjacent pairs.
* Matched 201 risk checks, including every drawdown and four horizon lengths at two confidence levels. For GBP versus USD per JPY, zero hurdle and 252-session scaling, an independent calculation reproduced −3.098042% total return, −5.369570% worst drawdown, 6.042621% volatility, −0.719866 Sharpe, −0.999396 Sortino, 0.398516 beta and 0.499112 simple-return correlation. The 155 overlapping 21-session losses gave 2.933274% nearest-rank VaR at 95%. Expected shortfall was 3.249537% using the seven largest losses plus 75% of the eighth divided by 7.75.

## Earlier scoped reviews at previous candidate revisions

The previous [draft 2a60fc838f54f28a32ae4b777e2275d84f378dac](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/commit/2a60fc838f54f28a32ae4b777e2275d84f378dac) passed [its own job](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50574928562) with 798 Python tests, 159 JavaScript and Worker test files and 165 selected desktop markers. That draft superseded `f188d8790350a44e7764e667bbf52273d2ac080b` ([50573012996](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50573012996)), which passed its own CI with 797 Python discovery tests, 158 JavaScript and Worker files and 160 selected browser checks. That prior draft superseded `c807a2b5b96002473b685d9d4835fc5885064770` ([50567450682](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50567450682)). Four source branches changed its 14 paths across eight existing IDs under #132 reservations 7879105863, 7879123984, 7879201735 and 7879264368. Applied a two-file disclosure correction under 7879545136 and the three-file #326 delta to its reviewed #315 parent under reservation 7879407890. Compared every Git blob, file type and mode with main plus all 19 disjoint source PRs and that one dependent change. Draft #318 remains separate. The source reviews below cover the indicated behavior. The combined tests use the same files. Earlier scoped results remain historical where there was no fresh independent exercise.

### Independent checks at the preceding revision

Separate read-only reviewers examined `2a60fc838f54f28a32ae4b777e2275d84f378dac` on GitHub. File comparisons matched the two disclosure files to #303 and the three saved-score files to #326. One reviewer checked the Microsoft share count, dates and index against the [SEC filing index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) and [primary 10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm). The filing reports 7,426,194,552 shares on October 22, 2026 for the quarter ended September 30. The strict prior-day snapshot excluded October 28 and included October 29. The EPS bridge uses weighted-average shares on a separate basis. Nine filing tests covered the link and issuer reset. This evidence covers the filing path only.

Other reviewers checked the annual financial statements, discounting, sensitivity axes, policy and liquidity releases, USDA tables and disclosure classifications. The November 2026 corn balance yielded 10.8151% stocks to use, down 0.5249 percentage points from October. The 2026 liquidity archive consists of selected dated publications. An automated live update path remains open. The filing and calculation checks below used primary documents and functions loaded from this revision. Browser fixtures cannot establish live data access. These reviews are separate from formal GitHub approval, feature acceptance and the owner’s release decision.

### Annual SEC accounts

* **YEL-TERMINAL-014, YEL-TERMINAL-015 and YEL-TERMINAL-016.** On #313, the annual comparison could use a contradictory amount in a ratio or a download even after the common-size view withheld the percentage. Tested CIK, currency, unit, period, form, taxonomy and conflicting concept. A conflicting receipt now has no amount or SEC link. Independent checks covered a duplicate period and mismatched receipt, along with a valid zero. Different accessions within a period withhold the composite calculation while valid individual amounts remain inspectable. The comparison, CSV, XLSX and common-size CSV excluded a conflicting issuer at five widths. In-memory runs passed 187 filed comparison, 12 receipt and 12 annual factor assertions.
* **YEL-TERMINAL-022 and YEL-TERMINAL-023.** On #304, the Terminal long-term debt view requires both portions from the same filing. Missing cash or nonpositive equity affects only the dependent measure. Checked zero, negative amounts, net cash, absent opening year, filing-day exclusion and source changes. DuPont withholds the decomposition when income and revenue have different start dates. Eight issuer tests passed 121 assertions on both the standalone and combined files.

Selected [FY2025](https://www.sec.gov/Archives/edgar/data/789019/000095017025100235/msft-20250630.htm) and [FY2026](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) Microsoft 10-K amounts, in USD millions, were normalized to USD for a 25-check in-memory replay. Used original filing dates [2025-07-30](https://www.sec.gov/Archives/edgar/data/789019/000095017025100235/0000950170-25-100235-index.htm) and [2026-07-29](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm). The replay includes deliberately inconsistent controls. It does not exercise full XBRL extraction.

| June fiscal year | Current portion | Noncurrent | Total long-term debt | Cash and equivalents | Debt less cash | Book equity | Debt / equity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2025 | 2,999 | 40,152 | 43,151 | 30,242 | 12,909 | 343,479 | 0.125629× |
| 2026 | 9,227 | 31,067 | 40,294 | 20,935 | 19,359 | 442,387 | 0.091083× |

Independent reviewer calculations reproduced the −2,857 debt change, 40.3054% net margin, 19.4208% ROA and 34.0386% ROE. Return denominators use mean assets and equity. FY2026 revenue was 331,839, net income 133,749, operating cash 182,935 and PP&E payments 115,948. Free cash flow under this definition was 66,987. These debt measures exclude short-term borrowing and do not infer sector comparability.

The [Apple FY2024 annual filing](https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/aapl-20240928.htm) provided a second arithmetic check. Used both balance sheets as published together in that edition. Total term debt fell from 105,103 to 96,662 million USD. The debt to equity ratio rose from 1.691227× to 1.697313× because equity contracted. The same candidate reproduced ROA of 26.1262% and ROE of 157.4125%. These are normalized, manually selected statement amounts.

### Dated government releases

* **YEL-MACRO-007, #325.** Verified eight Federal Reserve and eight ECB statements from October through December 2026 against the public originals. Independent checks matched 64/64 balances and 16/16 observation and publication pairs. [Fed H.4.1](https://www.federalreserve.gov/releases/h41/20261217/) uses Wednesday levels, including 2,919,473 in reserve balances and 8,921 primary credit on December 16 in USD millions. [Eurosystem accounts](https://www.ecb.europa.eu/press/annual-reports-financial-statements/wfs/2026/html/ecb.fst261215.en.html) use Friday balances in EUR millions. Total assets increased 7,004 in the last interval. The ECB transaction change was 7,003. Checked 297 assertions across liquidity and policy decisions. The publication filter is exclusive and tests include a holiday, reversed dates, missing history and a failed indicator request. No current feed or currency conversion is implied.
* **YEL-MACRO-073 and YEL-MACRO-074, #308.** Matched all six corn rows to the October and November 2026 US WASDE tables and 12/12 sales, exports and outstanding values to four FAS releases dated February 20 through March 12. [Source pages and definitions](../CROP_TRADE.md) include the September corn year. The 2026/27 forecast for ending stocks fell by 91 million bushels. March 5 net sales of 1,503.3 thousand metric tons use the published summary. Rounding individual components gives 1,503.2. The February 26 unexplained difference remains visible at −0.1. Checked 126 assertions, release cutoffs, switching crops, history and private file isolation. Worldwide, current and continuous coverage remains open.

### Additional annual statement comparisons

Used paired statements from each FY2026 10-K as inputs to the annual reader. For [Costco](https://www.sec.gov/Archives/edgar/data/909832/000090983226000093/cost-20260830.htm), current maturities of 2,248 plus 3,914 beyond one year produced 6,162 million USD. The prior total was 5,788 million. The increase was 374 million. With 20,207 million in cash, debt less cash was negative 14,045 million. ROE and ROA were 28.4021% and 11.1060% using average balance sheets. For [NVIDIA](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm), ROE and ROA were 101.4851% and 75.4180%. In a separate missing-data check, withheld the current portion of long-term debt. The reader correctly withheld both totals. These are manually selected normalized inputs for arithmetic checks. They do not validate ingestion or imply a missing balance in NVIDIA’s filing.

### Correction timing and receipt identity

**YEL-TERMINAL-018 and YEL-TERMINAL-019.** Replayed two separate vintages of Massimo Group’s FY2024 statements. The [March 26, 2025 Form 10-K](https://www.sec.gov/Archives/edgar/data/1952853/000164117225000763/form10-k.htm) showed revenue of USD 111,209,142. The [May 20, 2025 Form 10-K/A](https://www.sec.gov/Archives/edgar/data/1952853/000164117225011711/form10-ka.htm) reduced revenue by USD 1,883,400 to 109,325,742. Both reported 115,037,544 for the prior year.

| Source vintage | Revenue growth | Gross margin | Operating margin | Net margin | First eligible cutoff |
| --- | ---: | ---: | ---: | ---: | --- |
| 10-K | −3.3280% | 30.8818% | 6.1254% | 2.8363% | March 27, 2025 |
| 10-K/A | −4.9652% | 29.6910% | 4.6188% | 1.6116% | May 21, 2025 |

The 33 in-memory checks used selected filing values, with a separate input packet for each vintage. They covered both filing-day exclusions, earlier dates, exact filing links, amounts, growth, common-size lines and duplicate-year rejection. A combined packet with both editions for the same periods failed closed. This does not prove automatic as-of selection or recovery of the older amount from a newer snapshot.

### Workforce disclosure review

**YEL-INTEL-011.** [Pacific Biosciences](https://www.sec.gov/Archives/edgar/data/1299130/000129913026000117/0001299130-26-000117.txt) reported a planned reduction of approximately 40 employees, or 8%, in the August 5, 2026 8-K. The prior wording check misidentified a sentence about expected future completion as implementation. #303 corrected this under reservation 7879545136. A new [Blaize 8-K](https://www.sec.gov/Archives/edgar/data/1871638/000187163826000057/0001871638-26-000057.txt) filed September 30 described an implemented plan affecting about 26%. The reader preserved the distinction and withheld effective dates in both cases.

The EDGAR text representations included 18 and 14 document blocks respectively. The two replays yielded five workforce and six covenant passages for Pacific Biosciences and three workforce passages for Blaize. The passage review uses a filing-through date. Each submission was rejected for a different issuer or the preceding date. The separate SEC issuer snapshot uses a strict prior-day rule. In-memory checks passed 163 assertions on disclosure language, dates and earlier filing review. These were generic passage reviews. The reader has no dedicated Item 2.05 section extractor. The committed regression test uses short wording examples. The public submissions were checked separately in memory. The examples are passage candidates. They do not measure corpus precision, establish an effective date or replace employer review.

### Saved score coverage

**YEL-QUANT-019 and YEL-QUANT-021.** A read-only review identified a saved percentile of null contributing weight and being coerced to zero. Reproduced the effect on `f188d8790350a44e7764e667bbf52273d2ac080b`. PR #326 follows #315 in sequence, with the only shared file `research/workbench.js`. The source calculation engine stays untouched. A component must have a finite numeric percentile between 0 and 100 inclusive to contribute covered weight. In an equal-weight mix of 90 and null, the missing component yields an ineligible result at 75% required coverage and a score of 90 at 50%. A real zero yields 45. Verified 60 in-memory checks including malformed input, ties, prior eligibility, saved data immutability and Terminal checks. The first loopback test used a private function outside its scope. [Run 50573605239](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50573605239) failed. The corrected test uses the actual Scan form and its quality strategy threshold of 70% across five desktop widths.

### Additional calculation evidence

**YEL-DEALS-001 and YEL-DEALS-012.** Independently reviewed the forecast and recalculated all 25 enterprise values in the 5 × 5 sensitivity grid. The only historical input for this example is [Apple FY2023 net sales](https://www.sec.gov/Archives/edgar/data/320193/000032019323000106/aapl-20230930.htm) of USD 383,285 million. The following are illustrative assumptions, with no inference of a market value. Used five years of 5% growth, 20% operating margin, a 25% tax rate, depreciation and amortization of 3% of sales, capex of 4% of sales and working capital at 10% of incremental sales. At a 10% discount rate and 2% terminal growth, the enterprise value in USD millions is 749,640.0766, comprising 225,902.0314 forecast present value and 523,738.0452 terminal present value.

The sensitivity study varied discount rates from 8% to 12% and terminal growth from 1% to 3%. Verified direction on both axes, the unchanged base, zero shares, malformed assumptions and blank invalid cells. All 25 numbers matched the workbook's USD-million scale. These 106 in-memory checks include direct examination of the generated worksheet data. This calculation used a local UTF-8 encoder for the in-memory harness. Broader independent UI and real issuer workflow checks remain open.

The initial desktop coverage patch was reviewed again after the test correction. The 60 checks include the Terminal verdict for null versus zero. The read-only Quant review also checked midranks, ties and factor-specific coverage. Full representative cohort and historical rank validation remain outstanding.

## Supporting checks from earlier drafts

Earlier results below used `c807a2b5b96002473b685d9d4835fc5885064770` or its recorded predecessors. Links to files point to the updated candidate for inspection. New runs and comparisons are called out above. No historical review transfers full feature acceptance to a new SHA.

* #319 · `780109a5e9c3e30f484c0a3a989c2bc0aedc0b8b` · [CI 50565749048](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50565749048) · YEL-TERMINAL-027, YEL-UI-021 · tests/test_release_issuer.py
* #320 · `f89be89fd429a23d8c0b2d7cc54ed89d464516e8` · [CI 50562153505](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50562153505) · YEL-TERMINAL-032, YEL-TERMINAL-037, YEL-TERMINAL-038, YEL-TERMINAL-039, YEL-TERMINAL-040, YEL-TERMINAL-041, YEL-TERMINAL-042, YEL-TERMINAL-043, YEL-TERMINAL-044, YEL-TERMINAL-046, YEL-TERMINAL-047 · tests/test_daily_desk.cjs, tests/test_daily_studies_desktop.py
* #321 · `d070c0b8bccb2c67ec80f99e9456b30ee9ad8c01` · [CI 50560540504](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50560540504) · YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-020, YEL-TERMINAL-021, YEL-TERMINAL-024, YEL-TERMINAL-025, YEL-TERMINAL-031 · tests/test_annual_cash_checks.cjs, tests/test_annual_cash_desktop.py
* #324 · `659b7cb3b7cb164152c61d537e45509a48ce7319` · [CI 50562368481](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50562368481) · YEL-UI-002, YEL-UI-003, YEL-UI-006, YEL-UI-017, YEL-UI-023, YEL-UI-024 · tests/browser_command_directory.py, tests/test_command_desktop.py

**Share disclosure.** The [Microsoft 10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm) reports 7,426,194,552 shares on October 22, 2026. The September 30 quarter was filed on October 28. The [canonical index](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) must come from the share record. The import and report replay checks the monitor export, Terminal link, missing quarterly metadata and switching to another issuer. The report uses a prior-day rule and excludes the filing through October 28. It appears on October 29. This checks a real disclosure in an isolated listing harness. The same replay verifies the July 1 to September 30 Note 2 denominators. Microsoft reported 7,426 million basic and 7,446 million diluted weighted shares, a difference of 20 million or 0.27% of basic. The source comparison checked the amounts and scale. The test uses transcribed observations. Full quarterly XBRL extraction and the live archive still require independent evidence.

**Daily charts.** [Daily studies](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/2a60fc838f54f28a32ae4b777e2275d84f378dac/docs/DAILY_STUDIES.md) accept authorized private bars and a separate benchmark without a file. The independent reviewer identified a mixed-delimiter header defect. A separate numerical regression identified false correlation for constant returns. The prior head 32c304bb55d8a853b84b8ba6d12c1517d041d1d9 is superseded. Re-review passed after correction. Constant returns on either side now withhold correlation. The seasonality test opens the table and checks a February return with the terminal month excluded. Checks include the MACD signal and histogram, sparse intervals, reference removal and rejecting a bad replacement. Deterministic vectors are test data. Exchange-session completeness and public price display rights remain open.

**Annual comparisons.** [Annual checks](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/2a60fc838f54f28a32ae4b777e2275d84f378dac/docs/ANNUAL_CASH_CHECKS.md) compare consecutive fiscal years with compatible SEC receipts. All 18 input amounts matched the [Microsoft FY2026 10-K](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) across FY2026 and FY2025. In USD millions, operating cash 182,935 less capital expenditure 115,948 gives free cash flow 66,987. Current assets 207,710 less current liabilities 168,825 gives working capital 38,885. Revenue growth was 17.79% and accruals over average assets were −7.14%. The report requires normalized ten-digit CIKs and uses eligible versions at report cutoff. A historical publication-vintage reconstruction still needs its own source history.

**Command directory.** The existing five-width command script now runs through unittest discovery. It covers 17 routes, 11 tabs, arrow keys, Escape focus, ambiguous issuers, second-tab pins, recent searches and workspace restoration. All use isolated browser contexts. Cross-device behavior and full accessibility remain open.

These reviews cover specific behavior. They do not constitute GitHub approvals or full feature acceptance.

## Earlier 20 December checks

The prior draft `c807a2b5b96002473b685d9d4835fc5885064770` superseded `6d0e59f14ce821abf69b8441ff963e8ac6f14f92` and [50563015930](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50563015930). Eleven paths changed under #132 reservations 7878227361, 7878340631 and 7878490414. The 19 source PRs have disjoint changes relative to main. Draft #318 and the individual source PRs remain separate. Each of the following source revisions received a read-only review. The checks below establish particular behaviors and leave full acceptance open.

* #325 · `5d501a9f0bcd04bfdb307f9b750a8f0c1311f2c1` · [CI 50571446957](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50571446957) · YEL-MACRO-007 · tests/test_policy_decisions.cjs and tests/test_policy_decisions_browser.py. The first browser run could not locate the bank selector. Explicit control labels corrected that failure. Verified all eight 2025 decisions per institution, including 13 holds and 11 cuts across the three. Net changes were −75 bp in the [US target range](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm), −100 bp for the [ECB deposit facility](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html) and −100 bp for [UK Bank Rate](https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp). The control uses announcement dates and links each decision. Confirmed the four UK changes against the Bank of England rate history. Covered 170 in-memory assertions, a missing month, invalid selection, update timing, net changes and a failed indicator request. These earlier checks cover the 2025 archive. The linked revision also includes the subsequent liquidity work.
* #316 · YEL-RISK-003, YEL-RISK-004, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009 and YEL-RISK-013. Confirmed 40 paired EUR and GBP prices in USD and three explicit ND rows from Federal Reserve Board H.10 releases [Jan 6](https://www.federalreserve.gov/releases/h10/20250106/), [Jan 13](https://www.federalreserve.gov/releases/h10/20250113/), [Jan 21](https://www.federalreserve.gov/releases/h10/20250121/), [Jan 27](https://www.federalreserve.gov/releases/h10/20250127/), [Feb 3](https://www.federalreserve.gov/releases/h10/20250203/), [Feb 10](https://www.federalreserve.gov/releases/h10/20250210/), [Feb 18](https://www.federalreserve.gov/releases/h10/20250218/), [Feb 24](https://www.federalreserve.gov/releases/h10/20250224/) and [Mar 3](https://www.federalreserve.gov/releases/h10/20250303/), 2025. Each release is eligible only on later report dates. The 39 returns gave EUR +1.37%, GBP +1.74%, EUR peak Jan 24 and trough Feb 3 with −2.26% drawdown. Independent endpoint calculations reproduced 95% and 99% historical losses and expected shortfall for all four horizons. Tested 152 assertions in memory, plus desktop switching between the historical series, local entry and CSV. Sparse histories suppress session-based estimates. The calendar test only flags gaps. It cannot certify a complete trading calendar.

| Sessions | Overlapping windows | VaR 95% | ES 95% | VaR 99% | ES 99% |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 39 | 0.9511% | 1.0699% | 1.1827% | 1.1827% |
| 5 | 35 | 1.8082% | 1.9459% | 2.0492% | 2.0492% |
| 10 | 30 | 1.7156% | 1.7511% | 1.7689% | 1.7689% |
| 21 | 19 | 0.1617% | 0.1617% | 0.1617% | 0.1617% |

Positive percentages represent losses. At 21 sessions, both tail weights are below one observation. All four statistics reduce to the largest observed loss. Windows share observations. No inference about forward risk or live account returns follows from this comparison.

* #303 · YEL-INTEL-007, YEL-INTEL-011 and YEL-INTEL-013. A browser failure exposed a notice date hidden by an introductory sentence. The parser now retains unambiguous dates after neutral text and withholds conditional or withdrawn effective dates. Checked 149 in-memory assertions. Replayed five public 8-K submissions as continuous line-numbered text from EDGAR, verifying start and end markers, balanced document boundaries, CIK, accession and filing dates. A separate reviewer reproduced all five results from 37,779 contiguous text lines using the candidate parser. Checked wrong issuer, early cutoff and truncated primary text on each submission. All 15 were rejected. These are text renderings, without raw archive byte checks or redistribution. Exhibit presence does not establish interpretation of every exhibit. Counts below are candidate passages and may refer to the same event.

| SEC source | Filed | Documents | Passage candidates |
| --- | --- | ---: | --- |
| [Citigroup 0001104659-20-113933](https://www.sec.gov/Archives/edgar/data/831001/000110465920113933/0001104659-20-113933.txt) | 2020-10-09 | 17 | 6 regulatory |
| [Citigroup 0001104659-24-079001](https://www.sec.gov/Archives/edgar/data/831001/000110465924079001/0001104659-24-079001.txt) | 2024-07-10 | 17 | 5 regulatory including 2 amendment cues |
| [Blue Ridge Bankshares 0001193125-24-015560](https://www.sec.gov/Archives/edgar/data/842717/000119312524015560/0001193125-24-015560.txt) | 2024-01-25 | 13 | 4 regulatory and 3 covenant |
| [Codiak BioSciences 0001193125-23-079964](https://www.sec.gov/Archives/edgar/data/1659352/000119312523079964/0001193125-23-079964.txt) | 2023-03-27 | 14 | 4 workforce |
| [Beyond Meat 0001655210-22-000206](https://www.sec.gov/Archives/edgar/data/1655210/000165521022000206/0001655210-22-000206.txt) | 2022-10-14 | 14 | 7 workforce |

Excluded Robinhood 0001783879-22-000162 because the text rendering stopped at line 116. Noranda and ContextLogic primary filings informed test cases, but full submissions were unavailable. No automated legal findings, complete employer resolution or corpus-wide precision claim. The required import for private submissions remains local.

## Earlier source comparisons

These are calculation checks using real observations. They do not establish production feed availability, entitlements, or complete feature acceptance.

**Terminal annuals · YEL-TERMINAL-018 through 021.** Compared the candidate's `annualCashChecks` with two FY2024 SEC presentations beyond Microsoft. An independent reviewer checked the reported line items and derived figures. In memory, supplied amounts in whole USD, annual evidence with the reported filing date and accession, and a positive PP&E outlay. This verifies the arithmetic under normalized inputs. Receipt tags were provided for the test, so raw XBRL selection and archive ingestion remain open.

| SEC source | Revenue / prior year | Operating profit | Operating cash | Capex | Growth | Operating margin | Free cash flow |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Apple](https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/0000320193-24-000123-index.html) | 391,035 / 383,285 | 123,216 | 118,254 | 9,447 | 2.02% | 31.51% | 108,807 |
| [Alphabet](https://www.sec.gov/Archives/edgar/data/1652044/000165204425000014/goog-20241231.htm) | 350,018 / 307,394 | 112,390 | 125,309 | 52,535 | 13.87% | 32.11% | 72,774 |

Amounts in USD millions. Apple filed on 2024-11-01 and Alphabet on 2025-02-05. The replay applied the 2025-02-06 cutoff and rejected a filing-day cutoff, mismatched issuer and negative outlay on both examples.

**Level studies · YEL-TERMINAL-037, 038, 039, 040 and 043.** Tested `TerminalMath.technical` on the 40 H.10 observations above, in USD per EUR. These are New York noon buying rates. They cannot establish exchange-close, adjusted-equity, volume or intraday behavior. On February 28, 2025, the 14-observation SMA and EMA were 1.0433928571 and 1.0435689246, RSI 49.6890496721, and the lower and upper bands at two population standard deviations were 1.0319517123 and 1.0548340020. The sample standard deviation of 14 log returns annualized with 252 sessions was 7.3197036008%. The first signal appeared on February 20, giving only seven defined signals. A first comparison disagreed on signal and histogram. Recalculation with explicit geometric weights, SMA initialization and all 15 MACD levels gave MACD 0.0027045370, signal 0.0029368133 and histogram −0.0002322763, matching the candidate. A second reviewer independently confirmed the signal and the complete seven-value signal sequence.

**US curve · YEL-MACRO-009.** This is an additional read-only check on the existing curve implementation. The [Federal Reserve H.15](https://www.federalreserve.gov/releases/h15/) page was dated December 18, 2026 at retrieval. Its content changes with each release. Replayed December 11, 14, 15, 16 and 17 nominal constant maturities and the effective funds rate through `treasuryWindow`, `treasuryMoves` and `curveMoveExport`. Across ten chronological pairs, the five rate changes and six slope changes matched 110 independent integer-basis-point comparisons, including export dates and changes. The independently reviewed endpoint changes for 3M, 2Y, 10Y, 30Y and effective funds were +3, +7, +11, +12 and 0 bp. The 10Y less 2Y slope widened from 14 to 18 bp. Dropping the first 2Y observation withheld its change and the three dependent slope changes while preserving the other three. December 12 was correctly ineligible. No FRED request was made in this test.

## Earlier primary-source checks

These observations retain their original scope and dates. The updated draft was compared against every source file and tested together. Previous observations do not establish current live availability.

* **YEL-INTEL-027 and YEL-INTEL-035.** Compared the corn asset with five USDA NASS Crop Production Annual Summary releases dated [2022-01-12](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/sn00c1252/g158cj98r/cropan22.pdf#page=11), [2023-01-12](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/9306v916d/wm119139b/cropan23.pdf#page=10), [2024-01-12](https://esmis.nal.usda.gov/usda-esmis/files/k3569432s/ns065v292/tm70ph00b/cropan24.pdf#page=10), [2025-01-10](https://esmis.nal.usda.gov/sites/default/release-files/k3569432s/nk324887m/qn59s0097/cropan25.pdf#page=10), [2026-01-12](https://esmis.nal.usda.gov/sites/default/release-files/795725/cropan26.pdf#page=10). For each edition, matched state names, year columns, units and the 48 state rows on both pages. Three seasons per edition times three measurements gave 432 cells per edition. The 1,845 numeric values and 315 unavailable cells all agreed, excluding US totals. Harvested area uses thousands of acres, yield uses bushels per acre and production uses thousands of bushels. Iowa's 2025 values independently reconciled as 13,200 × 210 = 2,772,000. This validates the transcription. The retrospective peer median still needs prospective validation and broader crop and sensor coverage.
* **YEL-MACRO-073.** Checked all 30 selected [WASDE 652](https://esmis.nal.usda.gov/sites/default/release-files/3t945q76s/rf5610383/t148h943n/wasde0924.pdf#page=11) and [WASDE 677](https://esmis.nal.usda.gov/sites/default/release-files/796142/wasde1126.pdf#page=11) wheat figures. Opening stocks, production, imports, domestic use, exports and ending stocks in million bushels matched page 11 for each of five season and vintage combinations.
* **YEL-MACRO-074.** The FAS transaction tables dated [December 21, 2023](https://apps.fas.usda.gov/export-sales/Year2023/CAM%2012-14-23.pdf#page=4), [March 5, 2026](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%202-26-26.pdf#page=4) and [March 12, 2026](https://apps.fas.usda.gov/export-Sales/Year2026/CAM%203-5-26.pdf#page=4) support the two rows in each of those editions. Recalculated net sales from new sales less purchases and cancellations. The December 2023 publication gives 6,127.9 thousand metric tons outstanding for December 14 in the cited transactions table and 6,127.8 in a separate comparison table. The candidate preserves 6,127.9 with its source. The [February 20](https://apps.fas.usda.gov/export-sales/Year2026/CAM%202-12-26.pdf#page=4) and [February 26, 2026](https://apps.fas.usda.gov/export-sales/Year2026/CAM%202-19-26.pdf#page=4) editions support the remaining three rows. Used the published 288,000 metric tons for net wheat sales in the week ending February 12. An asterisk signifies a quantity under 0.05 thousand metric tons and cannot be assumed zero. All nine included weekly rows matched at reported precision.
* **YEL-EXPOSURE-029.** Matched all 20 displayed percentages and ordered source-country lists to [USGS Figure 2](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026.pdf#page=15), including footnote 3 on Hong Kong. Net import reliance is for 2025. The supplier lists refer to 2021–24. The table supplies neither company attribution nor country weights.
* **YEL-ATLAS-058.** Verified the [November 17 NASA announcement](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/) and [December 8 MCST confirmation](https://mcst.gsfc.nasa.gov/news/terra-modis-end-science) that science collection ended December 1. Instrument safe mode does not establish the timestamp of the final published product.
* **YEL-ATLAS-060.** Matched all 54 Central Park temperature and 1991–2020 normal values to nine completed-day [NWS New York CLINYC reports](https://forecast.weather.gov/product.php?site=NWS&issuedby=NYC&product=CLI&format=TXT&glossary=0). The NWS page rotates. Use bulletin IDs CDUS41 KOKX 020621, 030619, 040618 for November and 020632, 050627, 090617, 120622, 130616, 140653 for December 2026. Only next-morning issues were used. This covers one station and nine days.
* **YEL-BRAIN-030.** Independent review matched citation identity, titles, published and acquired dates, distribution and copyright text on eight NASA NTRS records. [20210010806](https://ntrs.nasa.gov/citations/20210010806), [20190032268](https://ntrs.nasa.gov/citations/20190032268), [20150003561](https://ntrs.nasa.gov/citations/20150003561), [20150003544](https://ntrs.nasa.gov/citations/20150003544), [20120009908](https://ntrs.nasa.gov/citations/20120009908), [20100003168](https://ntrs.nasa.gov/citations/20100003168), [19800007223](https://ntrs.nasa.gov/citations/19800007223), [19780022696](https://ntrs.nasa.gov/citations/19780022696). Some author and document-type labels are normalized for display. No assets were ingested. This does not verify continuous catalog availability.

The scoped checks apply to historical records at their cited dates. They confer no rights to redistribute additional data and do not qualify a live service.

## Source heads in the combined draft

| PR | Pinned source commit | Feature IDs | Head CI | Checks |
| --- | --- | --- | --- | --- |
| [#303](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/303) | `e196162099a28a53df31a86cd7a4849db23adbc7` | YEL-INTEL-007, YEL-INTEL-011, YEL-INTEL-013 | [50576992890](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50576992890) | `browser_disclosure_events.py`, `browser_passage_review.py`, `browser_terminal.py`, `test_disclosure_events.cjs` |
| [#304](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/304) | `431fceb701954a336ae58385a64da91a4120ace1` | YEL-TERMINAL-022, YEL-TERMINAL-023 | [50572473127](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50572473127) | `test_filing_layout.py`, `test_issuer_accounts.cjs` |
| [#306](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/306) | `b349cc8d625fb3817ca21a05b3a66beec15e078d` | YEL-INTEL-027, YEL-INTEL-035 | [50578372996](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50578372996) | `browser_agriculture.py`, `browser_world.py`, `test_nass_asset.py`, `test_nass_yields.cjs` |
| [#307](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/307) | `d67dc9a27bb071c307ce94767790bfa188f5a5df` | YEL-UI-002, YEL-UI-003, YEL-UI-017 | [50546257059](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50546257059) | `browser_research_routes.py`, `browser_sources.py`, `test_desk_navigation.cjs` |
| [#308](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/308) | `b492a815fc6ffe329394bd02995f29be3c2c73e9` | YEL-MACRO-073, YEL-MACRO-074 | [50571741015](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50571741015) | `browser_crop_trade.py`, `test_crop_trade.cjs` |
| [#309](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/309) | `f08494bf226fb1ed96f6735bf0de633056ea437f` | YEL-TERMINAL-062, YEL-TERMINAL-063 | [50548417652](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50548417652) | `browser_futures_curve.py`, `test_futures_curve.cjs` |
| [#310](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/310) | `b714463033f447d5fa31591ee609d8e5b724e335` | YEL-BRAIN-007 | [50548742275](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50548742275) | `browser_filing_digest.py`, `browser_financials.py`, `test_filing_digest.cjs` |
| [#311](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/311) | `d824945f64890abad7270e8b5383e0ab05dcc251` | YEL-BRAIN-030 | [50549560310](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50549560310) | `browser_connected.py`, `browser_ntrs_citations.py`, `test_ntrs_citations.cjs` |
| [#312](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/312) | `293dd804ea429781adf7f955dda8fbce4da0413b` | YEL-ATLAS-058 | [50552167421](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50552167421) | `browser_dashboard.py`, `browser_sensor_notice.py`, `test_sensor_notice.cjs` |
| [#313](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/313) | `cf225372816511547be00c947c1439961ee60f2e` | YEL-TERMINAL-014, YEL-TERMINAL-015, YEL-TERMINAL-016 | [50572047891](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50572047891) | `browser_filed_comparison.py`, `browser_openfigi_review.py`, `test_filed_comparison.cjs` |
| [#314](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/314) | `fd14d3c832bbd747ca89ed6598db71f4fab164bc` | YEL-ATLAS-060 | [50552029422](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50552029422) | `browser_global_releases.py`, `browser_market_views.py`, `test_global_releases.cjs` |
| [#315](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/315) | `4cee7d26c433294ee7e62315202342dfaa643054` | YEL-EXPOSURE-029 | [50552669071](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50552669071) | `browser_trade_baseline.py`, `browser_trade_exposure.py`, `test_trade_exposure.cjs` |
| [#316](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/316) | `d85d9e07be1f22004e93171fb8925bb4bb832f9e` | YEL-RISK-003, YEL-RISK-004, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009, YEL-RISK-013 | [50566923751](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50566923751) | `test_portfolio_risk.cjs`, `test_return_entry_browser.py` |
| [#317](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/317) | `d2f6b7808051e3c581c0b07c5c38d6db334126ac` | YEL-UI-005, YEL-UI-021, YEL-UI-022 | [50553592191](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50553592191) | `test_inspector_desktop.py` |
| [#319](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/319) | `780109a5e9c3e30f484c0a3a989c2bc0aedc0b8b` | YEL-TERMINAL-027, YEL-UI-021 | [50565749048](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50565749048) | `test_release_issuer.py` |
| [#320](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/320) | `f89be89fd429a23d8c0b2d7cc54ed89d464516e8` | YEL-TERMINAL-032, YEL-TERMINAL-037, YEL-TERMINAL-038, YEL-TERMINAL-039, YEL-TERMINAL-040, YEL-TERMINAL-041, YEL-TERMINAL-042, YEL-TERMINAL-043, YEL-TERMINAL-044, YEL-TERMINAL-046, YEL-TERMINAL-047 | [50562153505](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50562153505) | `test_daily_desk.cjs`, `test_daily_studies_desktop.py` |
| [#321](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/321) | `d070c0b8bccb2c67ec80f99e9456b30ee9ad8c01` | YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-020, YEL-TERMINAL-021, YEL-TERMINAL-024, YEL-TERMINAL-025, YEL-TERMINAL-031 | [50560540504](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50560540504) | `test_annual_cash_checks.cjs`, `test_annual_cash_desktop.py` |
| [#324](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/324) | `659b7cb3b7cb164152c61d537e45509a48ce7319` | YEL-UI-002, YEL-UI-003, YEL-UI-006, YEL-UI-017, YEL-UI-023, YEL-UI-024 | [50562368481](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50562368481) | `browser_command_directory.py`, `test_command_desktop.py` |
| [#325](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/325) | `5d501a9f0bcd04bfdb307f9b750a8f0c1311f2c1` | YEL-MACRO-007 | [50571446957](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50571446957) | `test_policy_decisions.cjs`, `test_policy_decisions_browser.py` |
| [#326](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/326) after #315 | `759219b4886561326ff354bb1210e0e7e49a53e4` | YEL-QUANT-019, YEL-QUANT-021 | [50573868887](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50573868887) | `test_desktop_weight_browser.py`, `test_desktop_weight_coverage.cjs` |
| [#327](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/327) after #326 | `3e399d7c60a289cc64b23d01a5385815829e061b` | YEL-DEALS-001, YEL-DEALS-012 | [50578768338](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50578768338) | `test_dcf_evidence_browser.py`, `test_valuation_js.cjs` |
| [#328](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/328) after #303 | `06d54374e6f7402154a15d6c63780993cae9150e` | YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-029, YEL-INTEL-015 | [50577796446](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50577796446) | `test_filing_vintages_browser.py`, `test_public_filing_desk.cjs` |

<details>
<summary>Merge history from #260 to the current main baseline</summary>

Review #315, #326 and #327 in that order for the workbench. Review #303 before #328 for the filing desk. No other files overlap across the source changes. The CSV refers to individual PRs. This index records the source head and GitHub's reported merge commit. Multiple PRs may share the same integration commit. See [the dated supplement](../blueprint/DEC19_DESKTOP_EVIDENCE.md) for the earlier body of work.

| PR | Source head | Merge commit |
| --- | --- | --- |
| [#260](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/260) | `015f8678d5f0cb70f1def109e196504ea90431eb` | `806d88494ec610939f04a92bcd56cf3b6ee05e66` |
| [#261](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/261) | `3812c67f4713f0e96383addb8ec9686f91c723db` | `9fd239ffdc446d93c2365b0be101d3b4549b9f3e` |
| [#262](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/262) | `4cfd1af3f46a0496d1a74d8476b38bfc0d98ab82` | `43fca52a32ef741c474ae06475059cfdf80ca5a9` |
| [#263](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/263) | `647b3e7521dee8d8d297a69220ca2645aeb17739` | `60f2e82907ad092e19fa8075963bf6e693bfcb04` |
| [#264](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/264) | `ee4dd33162789a30d7b70bccc44c1b6913760a7e` | `8a9b99501d98cd31b9d694d1f640f3b1ba02d970` |
| [#265](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/265) | `3aea9afc8fba692ef8b2ff97f18e0d6c9a250530` | `0d962ff098dcdb1812a46fc51939415c734387e1` |
| [#266](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/266) | `58b4389fd5b80c3e62fe5126681794b879e540bb` | `d346ee93c7d1b75179eb8eb85efdb79fb17ca5ab` |
| [#267](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/267) | `478e6acfedb8ce09c5a5e7a26804720cc89bace0` | `2c518f5906aa8b9160d5960d68851a6ec7ff2caf` |
| [#268](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/268) | `58003cb19ce0215e420a27b881153ea9baa8c075` | `f7f214ae54b293cbedc5ee070a38e3bd161b339c` |
| [#269](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/269) | `1c07a0b7097df254334cd58ae021d0988bde73b8` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#270](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/270) | `dc2f6c6cf150f4285c28fd8531d7c2f9307a85b2` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#271](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/271) | `cbd519eda999f359d813c96868f15104f5fa4f88` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#272](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/272) | `528a5b75cb3daeabd4bcee09928392b696310489` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#273](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/273) | `1ac73dbe20c7458fade21c21477b85394b7af043` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#274](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/274) | `9724d4f6f98f38b09039769ce0ac205a8a1cb4ad` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#275](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/275) | `546ca8d58b5696d5e9e3880cc2a54f4673f4c641` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#276](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/276) | `157ed609c828ed97eafef6a0423669fdcfb7cb02` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#277](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/277) | `579780e6d84d87462f90b7eafab2863cc4359008` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#278](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/278) | `97fc62f1edd889df2831fb21507b89bf9e204980` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#279](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/279) | `4d3d33f21d8c90b35a1e894bcde3c0291cadb0d9` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#280](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/280) | `f5504310652f2a41de491322186699ab294211fa` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#281](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/281) | `ce76ebf7e9be72f2c4f53cfbbd3a0fb615c98676` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#282](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/282) | `49be3fd83ccdbb30724208769fbe3b4082168f34` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#283](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/283) | `d9f1bb90cd33b28a28a64485b3488365a045f2fb` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#284](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/284) | `2311af36e487329b724f4f65e3fbaa8a1faef9b9` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#285](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/285) | `51670594dd367c36ee551818a780b5cf6de81c68` | `8ab7acb95422bcd04beb514f1fd315be274e82eb` |
| [#286](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/286) | `532cf80893a41f606cfe78241222e53b41c8f17a` | `4a3300e55441cba5b6a0d2a28c2bb4c6105add92` |
| [#287](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/287) | `8ab7acb95422bcd04beb514f1fd315be274e82eb` | `77a8c2eb5796c34b37eb9a127c52dd6685443e8b` |
| [#288](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/288) | `3c54dffdc9ad137ccaadaf02d0c166da1e08310c` | `4a3300e55441cba5b6a0d2a28c2bb4c6105add92` |
| [#289](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/289) | `299d3e7c92007a814cf97e8da1b71d7ea8dea201` | `4a3300e55441cba5b6a0d2a28c2bb4c6105add92` |
| [#290](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/290) | `7edaf7bd8e1c0b03e33e1f03ac73d9d817a7f1da` | `4a3300e55441cba5b6a0d2a28c2bb4c6105add92` |
| [#291](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/291) | `490dae74ee632be4fc08bfcf5d0bcb78ac9b37a6` | `4a3300e55441cba5b6a0d2a28c2bb4c6105add92` |
| [#292](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/292) | `4a3300e55441cba5b6a0d2a28c2bb4c6105add92` | `083577f97952dd158418d2b97ee684c5c6ee37dd` |
| [#293](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/293) | `a72eae259da47ebad84b2d0d80c3622336f88d5d` | `bc88527fda037e1260f4ba24fcb119ed494dab0d` |
| [#294](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/294) | `3d42f9665f8bcb060ddfbfd6c9f544cd70dbd928` | `bc88527fda037e1260f4ba24fcb119ed494dab0d` |
| [#295](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/295) | `bc88527fda037e1260f4ba24fcb119ed494dab0d` | `0f642f0fed5f154f593f7081c70d5cdab742ae77` |
| [#296](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/296) | `92bac775127216789724b78a2ae8f4b6ff9594f7` | `a4358a6a47a14d76b8fdebcaa8c48856315ae221` |
| [#297](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/297) | `25ab6583dccbec014e6ae24419eb3041705c91d9` | `a4358a6a47a14d76b8fdebcaa8c48856315ae221` |
| [#298](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/298) | `2cc9457a6a2cd46dc8e3e3d5fbe99245a39bf1e7` | `90095797540ba91ca72aa55b847f4b5319a99579` |
| [#299](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/299) | `92a6afdbdf47a508921e5a1b1961fa5b8ddb2345` | `e8133d75ec4ab6b8450bba9d64b63f5598bc2907` |
| [#300](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/300) | `62a34bfe007036780b5898de5a57e38008701810` | `bc8d3647a7a93af49264981d888184644b4654d0` |
| [#301](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/301) | `be7ef48d35d1d8a2b121aa16b5a158cfe7725e7a` | `58f63f3e61f2d3b591e0656057185219d6bccbaf` |
| [#302](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/302) | `9ba1f7b1b175ef454c977f5997a1464e7c54cc10` | `9466ce4721681d020638abca39c49d8cc3330af8` |
| [#305](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/305) | `9466ce4721681d020638abca39c49d8cc3330af8` | `1404e8518814e44c7eace4f42d16ac24e991f2b6` |

</details>

## Environment and online checks

GitHub Actions supplied Chromium and Python for this checkout. The cloud status service reported a running environment. The executor failed its configuration capability query and could not execute even a working-directory check. There was no captured diagnostic record. Reconnect the existing cloud executor without changing rights or secrets to run independent shell checks and prepare a local Cloudflare rehearsal. No configuration, authorization, workflow, binding or production changes occurred. The public [original Worker manifest](https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/refresh.json) was inaccessible through the available web reader. The production revision above is the last one verified by release records. The last [connected browser check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50523208902) on the prior live revision recorded a shared flight-feed quota error with retry time 2026-12-19 18:40:07 UTC. That time has passed. Current flight coverage needs new evidence.

## Outstanding gates and manual release sequence

1. Keep the independently owned source PRs separate. Resolve outstanding checks on the exact candidate and retain file reservations in [#132](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132). Keep YEL-INTEL-043 and YEL-ATLAS-075 deferred. Atlas and Exposure still need product-owner visual decisions. Security owners retain access and execution decisions. Verify authenticated encrypted sync separately from anonymous denial.
2. Before any public feed use, confirm the applicable no-cost terms and display rights for prices, exchange data, news and research. Confirm freshness and geographical scope for each transport provider. Honor Retry-After. Keep fallback coverage distinct from worldwide coverage. The prior direct EIA HTTP 403 and WTO HTTP 500 from [50466145632](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466145632) do not establish invalid credentials. Keep FRED, EIA Table 5.3 and World Bank trade alternatives attributed. Check the December 23 EIA release once available.
3. Obtain the owner's explicit decision before any merge. After approved integration on main, verify the exact resulting tree and rerun the required checks against its SHA. Reconfirm free Actions and artifact capacity. This record authorizes no workflow dispatch.
4. Before separately authorized staging, validate a successful main SEC issuer run and its unexpired input. Artifact 17315314848 from [50502685787](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50502685787) was unexpired when checked and has a scheduled expiry of 2026-12-20 15:12:28 UTC. No refresh was triggered here. [Graphite financials](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/.github/workflows/graphite-financials.yml) takes the approved SEC run ID as `source_run` and publishes to staging during the build. Check real issuer coverage, current source dates and the new `verified-graphite-site` artifact. The prior stage artifact 17322828925 belongs to the older revision. The last verified SEC input and the prior Graphite site artifact 17315862384 are distinct. Do not use a site bundle as issuer input.
5. Obtain a separate production decision for the exact staged revision. [Graphite cutover](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/.github/workflows/graphite-cutover.yml) takes the successful staging run ID as `candidate`. Verify main, artifact origin, stage identity, `release_policy=sec_issuers_v1` and exact `build_commit`. Capture the currently serving Worker version and preserve the existing D1 and private service bindings before promotion. Never substitute the legacy refresh-site workflow.
6. Smoke-test the original Worker manifest, public financials, SEC source links and eligibility dates, issuer changes, WDI totals and missing values, browser routes, daily input isolation, transport freshness, denial of anonymous private reads and authorized encrypted sync. If promotion fails, the [rollback guard](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/e9a55587c68808200bd648db6b0b81179ba0e759/scripts/graphite_cutover.py) restores the captured prior Worker version only when the deployed annotation belongs to this promotion. Stop on a concurrent revision. Confirm the restored manifest, bindings and critical flows. A Git commit alone cannot identify the rollback Worker version.
