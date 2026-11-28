# AI and knowledge graph

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-BRAIN-001 | Universal relationship graph | Planned / unverified |
| YEL-BRAIN-002 | Natural language search | Partial / repo evidence; untested |
| YEL-BRAIN-003 | Semantic document search | Partial / repo evidence; untested |
| YEL-BRAIN-004 | Filing summarization | Planned / unverified |
| YEL-BRAIN-005 | Table extraction | Planned / unverified |
| YEL-BRAIN-006 | Document comparison | Planned / unverified |
| YEL-BRAIN-007 | Financial analysis | Partial / repo evidence; untested |
| YEL-BRAIN-008 | Economic analysis | Partial / repo evidence; untested |
| YEL-BRAIN-009 | Graph reasoning | Planned / unverified |
| YEL-BRAIN-010 | Geospatial analysis | Planned / unverified |
| YEL-BRAIN-011 | Anomaly detection | Planned / unverified |
| YEL-BRAIN-012 | Thesis generation | Partial / repo evidence; untested |
| YEL-BRAIN-013 | Counterargument discovery | Partial / repo evidence; untested |
| YEL-BRAIN-014 | Catalyst extraction | Planned / unverified |
| YEL-BRAIN-015 | Scenario modeling | Partial / repo evidence; untested |
| YEL-BRAIN-016 | Forecasting | Planned / unverified |
| YEL-BRAIN-017 | Risk analysis | Planned / unverified |
| YEL-BRAIN-018 | Backtest orchestration | Planned / unverified |
| YEL-BRAIN-019 | Research reports and tearsheets | Partial / repo evidence; untested |
| YEL-BRAIN-020 | Continuous monitoring | Planned / unverified |
| YEL-BRAIN-021 | Data validation | Partial / repo evidence; untested |
| YEL-BRAIN-022 | Research planning | Planned / unverified |
| YEL-BRAIN-023 | Natural language screening | Planned / unverified |
| YEL-BRAIN-024 | Tool execution and audit logs | Planned / unverified |
| YEL-BRAIN-025 | Chief research orchestrator | Planned / unverified |
| YEL-BRAIN-026 | Equity macro quant risk agents | Planned / unverified |
| YEL-BRAIN-027 | Supply chain commodity geospatial agents | Planned / unverified |
| YEL-BRAIN-028 | Forensic accounting banking news agents | Planned / unverified |
| YEL-BRAIN-029 | Data engineering and research audit agents | Planned / unverified |

## NASA expansion — approved scope; implementation pending

- YEL-BRAIN-003 — Scientific research integration with Brain (expanded scope): Index permitted public text or metadata, cite exact report and date, distinguish research from commercial outcomes; enforce permissions, prompt-injection defenses and document rights.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## Additional NASA approvals
- YEL-BRAIN-030: new scientific multimedia library; metadata/link-first; asset-specific rights and permission gates before storage and AI indexing.

See [NASA capability extensions](../NASA_CAPABILITY_EXTENSIONS.md) for full acceptance criteria and licensing gates.

## OpenFIGI owner-approved scope
- YEL-BRAIN-021 — AI instrument identity resolution (Extend): Deterministic evidence and human approval; AI read-only; no restricted identifiers to external models; reversible decisions.
See [approved map](../OPENFIGI_APPROVED_PROPOSAL_MAP.csv); live entitlement and runtime pending.

## Companies House owner-approved scope
- YEL-BRAIN-003 — Filing document library (Extend).
- YEL-BRAIN-005 — AI accounts extraction (Extend).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## EDINET owner-approved scope
- YEL-BRAIN-005 — XBRL and CSV financial ingestion (Extend).
- YEL-BRAIN-004 — Multilingual AI filing analysis (Extend).
- YEL-BRAIN-003 — Historical filing library (Extend).
See [approved map](../EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Six requests verified, document containers only; English format, detailed form-code coverage, rights and runtime remain gated.

## Open DART owner-approved scope
- YEL-BRAIN-005 — Financial statement notes (Extend).
See [approved map](../OPEN_DART_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Eight sample requests passed; full endpoint, bulk, data rights and runtime remain gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-062 — YEL-BRAIN-021 — Transportation research evidence and uncertainty panels (Extend); Show observed versus inferred versus reported values, coverage, release vintage and source lineage; local inference only. Candidate sources: BTS; USACE; UN Comtrade; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-025 — YEL-BRAIN-003 — Earnings transcript access and document evidence controls (Extend); Separate public filing exhibits and licensed transcripts, speakers, event time, quote provenance and permitted processing; no premium retrieval. Candidate sources: Finnhub; Financial Modeling Prep; SEC EDGAR. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Finnhub, Financial Modeling Prep.
- B5-029 — YEL-BRAIN-005 — Financial statement extraction validation and restatement monitor (Extend); Compare original filing/table against structured facts, record amendments and accepted-at time; human review for material differences. Candidate sources: SEC EDGAR; SEC bulk; Tiingo; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Tiingo, Financial Modeling Prep.
- B5-066 — YEL-CORE-019 — Free-only provider selection and synthetic test fixtures (Extend); Prefer exact equivalent authorized source; reject paid endpoint, trials, upgrade, order routes and unlicensed fallback; synthetic test restricted schemas. Candidate sources: OpenFIGI; CFTC; SEC EDGAR; Treasury; GLEIF. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
Local model candidates: Qwen and Llama (specific checkpoint license, local hardware, benchmark and model-card review required; no blanket open-source claim). FAISS is an optional local vector-index backend alongside pgvector; benchmark recall, latency, persistence and deletion; no data sent externally. MLflow self-hosted candidate for experiment, model and evaluation lineage; no hosted paid service, telemetry, secret/payload logging or training on restricted data. Ollama, FinBERT, sentence-transformers, LangGraph/PydanticAI remain candidates. Map to YEL-BRAIN-003, 021, 024–029 and existing evaluation requirements; no new runtime claim.
