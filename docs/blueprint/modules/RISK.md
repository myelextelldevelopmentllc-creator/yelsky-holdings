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
