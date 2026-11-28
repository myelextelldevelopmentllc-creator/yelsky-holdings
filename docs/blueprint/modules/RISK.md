# Portfolio and risk

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-RISK-001 | Portfolio management | Partial / repo evidence; untested |
| YEL-RISK-002 | Performance attribution | Planned / unverified |
| YEL-RISK-003 | VaR | Planned / unverified |
| YEL-RISK-004 | CVaR | Planned / unverified |
| YEL-RISK-005 | Stress tests | Planned / unverified |
| YEL-RISK-006 | Monte Carlo | Planned / unverified |
| YEL-RISK-007 | Sharpe | Planned / unverified |
| YEL-RISK-008 | Sortino | Planned / unverified |
| YEL-RISK-009 | Drawdown | Partial / repo evidence; untested |
| YEL-RISK-010 | Optimization | Planned / unverified |
| YEL-RISK-011 | Sector and geographic exposure | Planned / unverified |
| YEL-RISK-012 | Factor exposure | Planned / unverified |
| YEL-RISK-013 | Benchmarking | Planned / unverified |
| YEL-RISK-014 | Rebalancing | Planned / unverified |
| YEL-RISK-015 | Paper trading | Partial / repo evidence; untested |
| YEL-RISK-016 | Backtesting | Planned / unverified |
| YEL-RISK-017 | Walk-forward testing | Planned / unverified |
| YEL-RISK-018 | Scenario testing | Planned / unverified |
| YEL-RISK-019 | Hedge modeling | Planned / unverified |
| YEL-RISK-020 | Trade journal | Partial / repo evidence; untested |
| YEL-RISK-021 | Liquidity and concentration | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-RISK-022 | Banking stress-test comparison | New — planned / unverified |

## OpenFIGI owner-approved scope
- YEL-RISK-021 — Duplicate exposure detection (Extend): Group proven share classes without collapsing distinct listings, ADRs or currencies; retain original gross/net positions.
- YEL-RISK-001 — Portfolio import and resolution (Extend): Only send authorized public identifiers; quantities/account details local; retain original import; human review ambiguity.
See [approved map](../OPENFIGI_APPROVED_PROPOSAL_MAP.csv); live entitlement and runtime pending.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-049 — YEL-EXPOSURE-035 — Multimodal freight substitution and capacity scenarios (New); Model hypothetical changes between maritime, rail, road and air from published aggregate mode shares and costs, not real-time rerouting. Candidate sources: BTS; USACE; UN Comtrade; BEA Input-Output Accounts. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-056 — YEL-QUANT-024 — Transportation activity as point-in-time economic factors (Extend); Archive source vintages, publication dates, lags and out-of-sample tests; no look-ahead bias or performance guarantees. Candidate sources: BTS; USACE; UN Comtrade; FRED. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.
- B4-058 — YEL-EXPOSURE-016 — Historical aggregate transport disruption exposure scenarios (Extend); Evaluate broad historical disruption scenarios and macro exposure from disclosed dependencies; no tactical targeting or live asset vulnerability maps. Candidate sources: BTS; USACE; UN Comtrade; SEC EDGAR. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-003 — YEL-TERMINAL-056 — Historical bid-ask spread and market liquidity analytics (New); Calculate spread and quoted depth only from permitted historical observations, sampling windows and venue; distinguish quote size from executed volume. Candidate sources: Alpaca Market Data; Massive; Tiingo. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Tiingo.
- B5-005 — YEL-TERMINAL-057 — VWAP and intraday execution benchmark research (New); Compute volume-weighted price with stated venue, eligible trade/bar definition, interval and missingness; research-only, no execution. Candidate sources: Alpaca Market Data; Massive; Twelve Data. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Twelve Data.
- B5-006 — YEL-TERMINAL-032 — Raw versus adjusted price and total-return reconciliation (Extend); Retain split/dividend-adjustment conventions and vintage; distinguish price return, reinvested return and currency conversion; test against synthetic actions. Candidate sources: Tiingo; Massive; Twelve Data; Alpha Vantage; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Massive, Twelve Data, Alpha Vantage, Financial Modeling Prep.
- B5-030 — YEL-TERMINAL-053 — Options chain pricing and open-interest dashboard (Extend); Keep contract identity separate from quotes and interest; distinguish indicative from OPRA and timestamps; quote rights and history gated. Candidate sources: Alpaca Market Data; Massive; Alpha Vantage. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Alpha Vantage.
- B5-031 — YEL-TERMINAL-061 — Option implied-volatility surface and skew (New); Use permitted quotes with exercise, dividend, rate and model assumptions; show expiry/strike/moneyness coverage and no-arbitrage diagnostics. Candidate sources: Alpaca Market Data; Massive; Alpha Vantage. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Alpha Vantage.
- B5-032 — YEL-RISK-023 — Options Greeks and portfolio scenario sensitivities (New); Compute or label source delta/gamma/vega/theta/rho and units; aggregate scenario exposures with model uncertainty, no trade execution. Candidate sources: Alpaca Market Data; Massive; Alpha Vantage. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Alpha Vantage.
- B5-035 — YEL-TERMINAL-063 — Continuous futures roll methodology and basis risk (New); Version explicit roll schedule, back-adjustment/ratio/return method, contract provenance, basis and gaps; no continuous data if price rights absent. Candidate sources: Massive; Alpha Vantage. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Massive, Alpha Vantage.
- B5-038 — YEL-RISK-024 — Implied versus realized volatility regime monitor (New); Compare horizon-matched volatility measures and realized return window with index methodology and licenses; not interchangeable. Candidate sources: Cboe VIX historical data; Alpha Vantage; Massive. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpha Vantage, Massive.
- B5-046 — YEL-TERMINAL-054 — SEC fund leverage, derivatives and liquidity disclosures (Extend); Read disclosed fund-level portfolio and derivatives data with reporting lags, confidentiality and missing values; distinguish notional from exposure. Candidate sources: SEC Form N-PORT. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-052 — YEL-QUANT-024 — Research factor library and methodology vintage (Extend); Record 3/5-factor, momentum, portfolios, region, risk-free and CIZ methodology break; check permission before persistent redistribution. Candidate sources: Kenneth French. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-056 — YEL-CORE-004 — Security-universe completeness and survivorship bias tests (Extend); Version as-of universe, historical listing evidence, delisting/return gaps and unresolved symbols; no silent use of current universe. Candidate sources: SEC EDGAR; OpenFIGI; Nasdaq Trader. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-058 — YEL-QUANT-024 — Accounting factor reproducibility and filing-lag controls (Extend); Backtest only information available by decision date; version formula, fiscal mapping, data winsorization and restatements. Candidate sources: SEC EDGAR; SEC bulk. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-059 — YEL-RISK-002 — Corporate-action aware benchmark and portfolio return attribution (Extend); Normalize split, dividend, FX and valuation timestamps for permitted series; separate price and total return; no fabricated data. Candidate sources: SEC EDGAR; Tiingo; Massive. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Massive.
- B5-060 — YEL-RISK-025 — Historical transaction-cost and slippage scenario modeling (New); Use hypothetical cost, spread and liquidity assumptions with sensitivity tests and coverage; no order placement or expected fill promise. Candidate sources: Alpaca Market Data; Massive; Tiingo. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Tiingo.
- B5-061 — YEL-MACRO-038 — Fundamentals-to-macro exposure decomposition (Extend); Link disclosed revenue/sector exposures and official macro variables; quantify uncertainty, no causal assertion. Candidate sources: SEC EDGAR; Treasury; ECB; BEA. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-062 — YEL-RISK-012 — Factor correlation and regime-dependent risk analysis (Extend); Use matched period, vintage, frequency, factor definitions and out-of-sample checks; distinguish regression from prediction. Candidate sources: Kenneth French; Treasury; FRED. Candidate functionality; no full feature/endpoint verification or production activation.


## Final Batch 6/7 owner-approved reconciliation
- YEL-RISK-005 (B6-009): Digital asset historical quality and depeg/liquidity stress — Validate gaps and stale observations; hypothetical depeg and liquidity shocks with sensitivity and no execution; extends existing risk and quality engines. Sources: CoinMarketCap; CoinGecko; DefiLlama.
- YEL-RISK-021 (B6-009): Digital asset historical quality and depeg/liquidity stress — Validate gaps and stale observations; hypothetical depeg and liquidity shocks with sensitivity and no execution; extends existing risk and quality engines. Sources: CoinMarketCap; CoinGecko; DefiLlama.
