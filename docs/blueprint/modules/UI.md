# Interface and Lab

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-UI-001 | Dense global homepage | Planned / unverified |
| YEL-UI-002 | Universal command bar | Partial / repo evidence; untested |
| YEL-UI-003 | Keyboard shortcuts | Partial / repo evidence; untested |
| YEL-UI-004 | Dockable resizable panels | Planned / unverified |
| YEL-UI-005 | Linked ticker context | Planned / unverified |
| YEL-UI-006 | Saved workspaces | Planned / unverified |
| YEL-UI-007 | Multi-monitor and ultrawide | Planned / unverified |
| YEL-UI-008 | Financial tables | Partial / repo evidence; untested |
| YEL-UI-009 | Interactive charts | Partial / repo evidence; untested |
| YEL-UI-010 | Graph navigation | Planned / unverified |
| YEL-UI-011 | Map layers | Planned / unverified |
| YEL-UI-012 | AI sidebar everywhere | Planned / unverified |
| YEL-UI-013 | Research notes | Partial / repo evidence; untested |
| YEL-UI-014 | Excel CSV PDF exports | Partial / repo evidence; untested |
| YEL-UI-015 | Python research environment | Planned / unverified |
| YEL-UI-016 | Custom algorithms | Planned / unverified |
| YEL-UI-017 | Help and command directory | Partial / repo evidence; untested |
| YEL-UI-018 | User accounts and permissions | Partial / repo evidence; untested |
| YEL-UI-019 | Notifications | Planned / unverified |
| YEL-UI-020 | Accessibility | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-UI-021 | Feature parity validation | New — planned / unverified |
| YEL-UI-022 | Cross-panel data inspector | New — planned / unverified |

## v0.3 additions and approved navigation scope
- YEL-UI-023 — Function favorites and pins: Pin/unpin functions and entities; persist by owner or browser and preserve legacy state.
- YEL-UI-024 — Navigation and entity history: Back/forward and recent entities restore valid panel context without destroying unsaved model edits.
- YEL-UI-025 — Shared historical date context: Linked panels use explicit as-of date and publication cutoff; unsupported historical views show unavailable.
- YEL-UI-026 — Cross-panel filter propagation: Opt-in linked group filters for country, industry, entity and time; independent panels stay unchanged.
- YEL-UI-027 — API Control Center: Display redacted credential status, entitlement, quota, last success, latency, freshness, coverage and rights; no keys in browser or logs.
Existing UI IDs retain functionality; see ../IMPLEMENTATION_PLAN_V03.md for parity, routes and acceptance gates.

## Terminal 2.0 shell (PR B)

Choose **Use Terminal 2.0** in the sidebar. **Use classic view** returns to the same open workspace. Both modes use the same research panels. The preference, pins, recent locations and named workspace templates are local to the browser.

Open **Functions / Ctrl K** (also Command K on Mac). Enter a function such as `EQS` for the scan builder or `FA` for filing facts. To open a particular published listing, enter a company and function, such as `AAPL US EQUITY FA`, then choose the matching exchange. Arrow keys change the selection, Enter opens it and Escape closes the directory.

The research terminal and the data inspector each start independent. Assign both to Group A or Group B to follow the same security. With independent selections, one company can stay in the inspector while another is open for research. A workspace template saves the function, research company, group assignments and inspector settings. Browser Back and Forward restore company and tab context within the current page session.

The inspector shows the published research cutoff, observation period or price date, units, snapshot ID and available source details. Annual SEC observations include the tag, filing date and accession when supplied. This release supports the published cutoff only. Historical date selection, general filter linking, dockable panels and the provider control center remain later work. **Open Brain** opens the existing Brain workspace with the research selection.

## NASA expansion — approved scope; implementation pending

- YEL-UI-022 — Satellite observation coverage inspector (expanded scope): Show collection/version, spatial footprint, effective resolution, observation/release time, valid pixel fraction, gaps, QA, rights and provenance; never imply global live coverage.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## Additional NASA approvals
- YEL-UI-027: credential health dashboard with redacted statuses, dated quota observations, expiry and rotation metadata. Never expose secret values.

See [NASA capability extensions](../NASA_CAPABILITY_EXTENSIONS.md) for full acceptance criteria and licensing gates.

## OpenFIGI owner-approved scope
- YEL-UI-028 — Universal Identifier Converter (New): Typed authorized identifier to FIGI candidates; show no-match, error, ambiguity and provenance; no reverse proprietary-ID promise.
- YEL-UI-027 — Security Master Data Quality Dashboard (Extend): Dedicated instrument quality and conflict queue; human review, reversible decision and evidence; missing/ambiguous counts; no silent merges.
See [approved map](../OPENFIGI_APPROVED_PROPOSAL_MAP.csv); live entitlement and runtime pending.

## Companies House owner-approved scope
- YEL-UI-029 — Private Markets Intelligence (New).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## EDINET owner-approved scope
- YEL-UI-030 — Bilingual Disclosure Workbench (New).
See [approved map](../EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Six requests verified, document containers only; English format, detailed form-code coverage, rights and runtime remain gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-062 — YEL-BRAIN-021 — Transportation research evidence and uncertainty panels (Extend); Show observed versus inferred versus reported values, coverage, release vintage and source lineage; local inference only. Candidate sources: BTS; USACE; UN Comtrade; FAO Fishery and Aquaculture Statistics. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-014 — YEL-CORE-017 — Market-data subscription and feed entitlement matrix (Extend); Record provider plan, field, venue, delay, permitted purpose, persistence, display and derivatives rights; unknown blocked, no paid or anonymous workaround. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; Alpaca Market Data; Massive; Finnhub; Financial Modeling Prep. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo, Alpaca Market Data, Massive, Finnhub, Financial Modeling Prep.
- B5-055 — YEL-UI-031 — Price source disagreement and missingness dashboard (New); Compare only lawfully obtained matching instrument/session/currency/adjustment records; display disagreement and data gaps, not synthetic truth. Candidate sources: OpenFIGI; Nasdaq Trader; SEC EDGAR; Massive; Alpaca Market Data; Twelve Data. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971. Restricted/deferred provider(s): Massive, Alpaca Market Data, Twelve Data.
- B5-057 — YEL-UI-031 — Data-feed staleness and observation timestamp diagnostics (Extend); Separate event, exchange, publication, receive and ingest timestamps; monitor delayed/closed-market observations without falsely claiming outage. Candidate sources: Alpaca Market Data; Massive; Twelve Data; Finnhub. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Alpaca Market Data, Massive, Twelve Data, Finnhub.
- B5-064 — YEL-CORE-018 — Provider credit-weight and rolling-budget accounting (Extend); Meter credits not just requests, unique symbols, bandwidth, per-plan and shared-account windows; fail closed on unknown headroom. Candidate sources: Twelve Data; Alpha Vantage; Tiingo; Alpaca Market Data; Massive; Finnhub; Financial Modeling Prep; OpenFIGI. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971. Restricted/deferred provider(s): Twelve Data, Alpha Vantage, Tiingo, Alpaca Market Data, Massive, Finnhub, Financial Modeling Prep.
