# Quantitative research

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-QUANT-001 | Custom equity screener | Partial / repo evidence; untested |
| YEL-QUANT-002 | Quality | Partial / repo evidence; untested |
| YEL-QUANT-003 | Value | Partial / repo evidence; untested |
| YEL-QUANT-004 | Growth | Partial / repo evidence; untested |
| YEL-QUANT-005 | Momentum | Planned / unverified |
| YEL-QUANT-006 | Short candidates | Planned / unverified |
| YEL-QUANT-007 | Distress | Planned / unverified |
| YEL-QUANT-008 | Deep value | Partial / repo evidence; untested |
| YEL-QUANT-009 | GARP | Partial / repo evidence; untested |
| YEL-QUANT-010 | Dividend | Planned / unverified |
| YEL-QUANT-011 | Microcap | Planned / unverified |
| YEL-QUANT-012 | Turnaround | Partial / repo evidence; untested |
| YEL-QUANT-013 | Event-driven | Partial / repo evidence; untested |
| YEL-QUANT-014 | Hedge candidates | Planned / unverified |
| YEL-QUANT-015 | Magic Formula | Planned / unverified |
| YEL-QUANT-016 | Piotroski F-score | Planned / unverified |
| YEL-QUANT-017 | Altman Z-score | Planned / unverified |
| YEL-QUANT-018 | Beneish M-score | Planned / unverified |
| YEL-QUANT-019 | Multi-factor scoring | Partial / repo evidence; untested |
| YEL-QUANT-020 | User strategies | Partial / repo evidence; untested |
| YEL-QUANT-021 | Factor percentile normalization | Partial / repo evidence; untested |
| YEL-QUANT-022 | Sector and country peer ranking | Partial / repo evidence; untested |
| YEL-QUANT-023 | Screen exclusions and explanations | Partial / repo evidence; untested |
| YEL-QUANT-024 | Historical factor snapshots | Partial / repo evidence; untested |
| YEL-QUANT-025 | Strategy comparison | Planned / unverified |

## Companies House owner-approved scope
- YEL-QUANT-026 — Private Company Screener (New).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## FINRA owner-approved scope
- YEL-QUANT-027 — Short Squeeze Risk Analyzer (New).
- YEL-QUANT-027 — Days-to-cover analysis (Extend).
See [approved map](../FINRA_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Seven requests passed, five sampled datasets only. Authorized noncommercial research only; no paid fallback or upgrade, proposed 1 GB/month local cap, rights and runtime metering pending.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-056 — YEL-QUANT-024 — Transportation activity as point-in-time economic factors (Extend); Archive source vintages, publication dates, lags and out-of-sample tests; no look-ahead bias or performance guarantees. Candidate sources: BTS; USACE; UN Comtrade; FRED. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-037 — YEL-EQUITY-011 — Futures positioning concentration and percentiles (Extend); Calculate net/gross position share and historical percentiles by contract/category and release vintage; no inference of individual traders. Candidate sources: CFTC. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-045 — YEL-EQUITY-010 — SEC fails-to-deliver outstanding balance analytics (Extend); Use published aggregate outstanding FTD balances, not daily new failures or short positions; preserve revisions and missing dates. Candidate sources: SEC bulk; FINRA. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-052 — YEL-QUANT-024 — Research factor library and methodology vintage (Extend); Record 3/5-factor, momentum, portfolios, region, risk-free and CIZ methodology break; check permission before persistent redistribution. Candidate sources: Kenneth French. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-058 — YEL-QUANT-024 — Accounting factor reproducibility and filing-lag controls (Extend); Backtest only information available by decision date; version formula, fiscal mapping, data winsorization and restatements. Candidate sources: SEC EDGAR; SEC bulk. Candidate functionality; no full feature/endpoint verification or production activation.
