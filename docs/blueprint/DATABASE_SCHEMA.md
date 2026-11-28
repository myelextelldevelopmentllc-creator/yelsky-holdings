# Proposed logical schema

Not executable migrations. Every applicable observation references entity, evidence and source IDs, observed/published/ingested times, units, currency, revision, methodology, license, confidence and verification status. Preserve raw and normalized values. Reuse current SQLite tables where possible; do not create duplicate masters. Existing names include issuers, securities, sources, filings, financial_facts, prices, screen_runs, factor_values, screen_results, security_observations, share_fact_conflicts, listing_snapshots and listing_observations. Map proposed data_sources to existing sources, listings to listing observations, and preserve original snapshot identity. See migration plan.

- `entities`
- `issuers`
- `securities`
- `listings`
- `identifiers`
- `countries`
- `exchanges`
- `currencies`
- `fx_rates`
- `accounting_standards`
- `filings`
- `financial_facts`
- `prices`
- `corporate_actions`
- `factor_values`
- `screen_runs`
- `screen_results`
- `economic_indicators`
- `economic_observations`
- `economic_vintages`
- `central_banks`
- `monetary_policy`
- `sovereign_debt`
- `trade_flows`
- `country_scores`
- `country_exposures`
- `sector_exposures`
- `data_sources`
- `data_coverage`
- `entity_relationships`
- `relationship_evidence`
- `supply_chain_edges`
- `corporate_exposures`
- `people`
- `directorships`
- `employment_roles`
- `analyst_coverage`
- `index_memberships`
- `institutional_holdings`
- `corporate_assets`
- `vessels`
- `vessel_positions`
- `vessel_registry`
- `vessel_ownership`
- `cargo_observations`
- `aircraft`
- `aircraft_positions`
- `airports`
- `ports`
- `port_calls`
- `port_terminals`
- `port_statistics`
- `shipping_routes`
- `trade_corridors`
- `energy_assets`
- `satellite_observations`
- `geospatial_events`
- `commodity_flows`
- `transport_activity`
- `asset_company_links`
- `entity_events`
- `graph_snapshots`
- `portfolios`
- `portfolio_positions`
- `backtest_runs`
- `model_versions`
- `ai_tool_runs`
- `research_reports`
- `users`
- `workspaces`
- `alerts`


## Universal identity pilot — YEL-CORE-001
`erl entity-migrate` creates additive issuer and listing identity tables and reconciles existing data. Rerun after ingestion to include new records. `erl entity-resolve CIK 320193 --scope SEC` or `erl entity-resolve TICKER AAPL --scope NASDAQ` returns all observed candidates. `--as-of` takes an ISO timestamp with timezone and filters by observation time. Run `erl entity-rollback` to remove only pilot tables.

Entities use deterministic UUIDs for CIK issuers and exchange/ticker listing slots. Listing IDs do not establish global instrument identity, share-class equivalence, ADR relationships or continuous ownership of a reused ticker. Existing security IDs, issuer keys, source hashes, observations, prices, screens and valuations retain their original representation. No external provider is called. Identifier evidence comes from SEC observations, source retrieval timestamps and immutable listing snapshots. An issuer with no source observation has a bridge ID but no evidence-backed identifier result. The cutoff reports what was observed, not a legally effective validity interval or proof a listing remains active.

Tables `entity_registry`, `entity_identifiers`, `entity_issuer_links` and `entity_listing_links` are created within a savepoint. Reconciliation and rollback preserve the caller transaction. Identifier evidence includes scheme, value, scope, observed timestamp and source. Ambiguous ticker lookups return multiple candidates. Later provider pilots must add instrument and cross-provider resolution with dated evidence before exposing global security joins.
