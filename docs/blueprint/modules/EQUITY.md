# Equity intelligence

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-EQUITY-001 | Index membership and weights | Planned / unverified |
| YEL-EQUITY-002 | Institutional holdings | Planned / unverified |
| YEL-EQUITY-003 | Insider ownership and transactions | Planned / unverified |
| YEL-EQUITY-004 | Hedge fund holdings | Planned / unverified |
| YEL-EQUITY-005 | ETF holdings | Planned / unverified |
| YEL-EQUITY-006 | Activist and significant shareholders | Planned / unverified |
| YEL-EQUITY-007 | Congressional disclosures | Planned / unverified |
| YEL-EQUITY-008 | Short interest | Planned / unverified |
| YEL-EQUITY-009 | Short-sale volume | Planned / unverified |
| YEL-EQUITY-010 | Failures to deliver | Planned / unverified |
| YEL-EQUITY-011 | CFTC positioning | Planned / unverified |
| YEL-EQUITY-012 | Insider clusters | Planned / unverified |
| YEL-EQUITY-013 | Analyst coverage and public ratings | Planned / unverified |
| YEL-EQUITY-014 | Competitor network | Planned / unverified |
| YEL-EQUITY-015 | Board members and committees | Planned / unverified |
| YEL-EQUITY-016 | Public executive and professional roles | Planned / unverified |
| YEL-EQUITY-017 | Workforce statistics | Planned / unverified |
| YEL-EQUITY-018 | Subsidiaries and joint ventures | Planned / unverified |
| YEL-EQUITY-019 | Acquisitions | Planned / unverified |
| YEL-EQUITY-020 | Auditors | Planned / unverified |
| YEL-EQUITY-021 | Legal and financial advisors | Planned / unverified |
| YEL-EQUITY-022 | Lenders | Planned / unverified |
| YEL-EQUITY-023 | Credit ratings where available | Planned / unverified |
| YEL-EQUITY-024 | Corporate bonds | Planned / unverified |
| YEL-EQUITY-025 | Government contracts | Planned / unverified |
| YEL-EQUITY-026 | Lobbying | Planned / unverified |
| YEL-EQUITY-027 | IP | Planned / unverified |
| YEL-EQUITY-028 | Litigation | Planned / unverified |
| YEL-EQUITY-029 | Physical assets | Planned / unverified |
| YEL-EQUITY-030 | ESG | Planned / unverified |
| YEL-EQUITY-031 | Corporate events | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-EQUITY-032 | Common shareholder graph | New — planned / unverified |
| YEL-EQUITY-033 | Overlapping directorships | New — planned / unverified |
| YEL-EQUITY-034 | Historical corporate control graph | New — planned / unverified |
| YEL-EQUITY-035 | Fund portfolio overlap analysis | New — planned / unverified |
| YEL-EQUITY-036 | Manufacturer and brand intelligence | New — planned / unverified |
| YEL-EQUITY-017 | Regional workforce monitor | Existing ID — expanded scope, status unchanged |
| YEL-EQUITY-028 | Corporate litigation monitor | Existing ID — expanded scope, status unchanged |

## OpenFIGI owner-approved scope
- YEL-EQUITY-037 — Instrument Intelligence (New): Represent instrument, composite and share-class FIGI separately; allow null parents and equal role IDs; distinguish ADR and issuer evidence.
- YEL-EQUITY-002 — Institutional holdings reconciliation (Extend): Join authorized disclosed identifiers with as-of evidence; retain unknowns and manager discretion; no holdings from FIGI.
- YEL-EQUITY-005 — ETF constituent reconciliation (Extend): Map dated permitted holdings; preserve classes and unresolved weights; no holdings supplied by OpenFIGI.
See [approved map](../OPENFIGI_APPROVED_PROPOSAL_MAP.csv); live entitlement and runtime pending.

## Companies House owner-approved scope
- YEL-EQUITY-034 — Corporate Control Transparency Monitor (Extend).
- YEL-EQUITY-034 — Beneficial ownership graph (Extend).
- YEL-EQUITY-034 — Historical corporate control (Extend).
- YEL-EQUITY-033 — Common directorship network (Extend).
- YEL-EQUITY-022 — Secured lender graph (Extend).
- YEL-EQUITY-018 — Foreign company establishments (Extend).
- YEL-EQUITY-034 — Overseas entity ownership (Extend).
- YEL-EQUITY-034 — Bulk beneficial ownership (Extend).
- YEL-EQUITY-034 — Real-time ownership alerts (Extend).
- YEL-EQUITY-034 — Real-time exemption alerts (Extend).
- YEL-EQUITY-034 — Real-time control statement alerts (Extend).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## EDINET owner-approved scope
- YEL-EQUITY-038 — Corporate Cross-Shareholding Intelligence (New).
- YEL-EQUITY-006 — Large shareholder position changes (Extend).
- YEL-EQUITY-031 — Extraordinary corporate event reports (Extend).
- YEL-EQUITY-020 — Auditor opinions and internal control reports (Extend).
- YEL-EQUITY-030 — Sustainability disclosures (Extend).
- YEL-EQUITY-017 — Workforce and employee compensation statistics (Extend).
See [approved map](../EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Six requests verified, document containers only; English format, detailed form-code coverage, rights and runtime remain gated.

## Open DART owner-approved scope
- YEL-EQUITY-039 — Audit Independence Monitor (New).
- YEL-EQUITY-006 — Minority Shareholder Intelligence (Extend).
- YEL-EQUITY-003 — Insider Trading Plan Monitor (Extend).
- YEL-EQUITY-006 — Largest shareholder changes (Extend).
- YEL-EQUITY-006 — Significant holdings reports (Extend).
- YEL-EQUITY-003 — Executive securities ownership (Extend).
- YEL-EQUITY-038 — Corporate cross-shareholding (Extend).
- YEL-EQUITY-015 — Independent director changes (Extend).
- YEL-EQUITY-017 — Workforce statistics (Extend).
- YEL-EQUITY-020 — Auditor opinions and contracts (Extend).
- YEL-EQUITY-024 — Debt issuance history (Extend).
- YEL-EQUITY-029 — Tangible asset transactions (Extend).
- YEL-EQUITY-038 — Corporate equity and equity-linked bond transactions (Extend).
- YEL-EQUITY-028 — Litigation alerts (Extend).
See [approved map](../OPEN_DART_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Eight sample requests passed; full endpoint, bulk, data rights and runtime remain gated.

## FINRA owner-approved scope
- YEL-EQUITY-040 — Dark Pool Activity Intelligence (New).
- YEL-EQUITY-041 — OTC Market Intelligence (New).
- YEL-EQUITY-042 — Block Trading Intelligence (New).
- YEL-EQUITY-008 — Consolidated short-interest history (Extend).
- YEL-EQUITY-009 — Daily short-sale volume (Extend).
- YEL-EQUITY-008 — Short-interest change alerts (Extend).
- YEL-EQUITY-010 — Regulation SHO threshold monitoring (Extend).
- YEL-EQUITY-040 — ATS and non-ATS trading concentration (Extend).
See [approved map](../FINRA_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Seven requests passed, five sampled datasets only. Authorized noncommercial research only; no paid fallback or upgrade, proposed 1 GB/month local cap, rights and runtime metering pending.

## Free API batch 2 owner-approved scope
- YEL-EQUITY-027 — Patent Assignment and Ownership History (USPTO, Extend, P2). Access deferred.

See [approved map](../FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_2_CAPABILITY_AUDIT.md) for source rights and bounded evidence. Free-only; no paid fallback or production activation; all dataset rights and runtime gates retained.

## Free API batch 3 owner-approved scope
- YEL-EQUITY-027 — Corporate Patent Portfolio and Applicant Matching (EPO OPS, Extend, P2).
- Related: YEL-EQUITY-028 ↔ YEL-INTEL-014 — Corporate Litigation Docket Explorer.
- YEL-EQUITY-028 — Patent and Intellectual Property Litigation Monitor (CourtListener, Extend, P2).
- Related: YEL-EQUITY-028 ↔ YEL-INTEL-013 — Securities Litigation and Regulatory Enforcement Cases.
- YEL-EQUITY-028 — Corporate Party and Public Counsel Relationship Evidence (CourtListener, Extend, P2).

See [approved map](../FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_3_CAPABILITY_AUDIT.md) for provider-specific evidence and rights. No paid access or production activation; PJM raw and derived data internal-only; ENTSO-E and PJM deferred; exact dataset rights and runtime enforcement gated.

## Batch 4 owner-approved scope
See [approved specifications](../FREE_API_BATCH_4_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent feature IDs. All Batch 4 integrations remain planned and rights-gated; zero paid access or live operational tracking.

- B4-057 — YEL-ATLAS-043 — Corporate carrier and infrastructure relationship graph (Extend); Use disclosed corporate operators, public facilities and contracts; evidence dates and confidence; no personal tracking. Candidate sources: SEC EDGAR; BTS; USACE; GLEIF. No authenticated/data requests in Batch 4; source-specific dataset access and rights unverified.

## Batch 5 owner-approved scope
See [approved specifications](../FREE_API_BATCH_5_APPROVED_CAPABILITIES.md) and [permanent ID map](../FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv). Related-module mappings are cross-references, not additional permanent IDs. Source-specific rights, free budgets and runtime controls are activation gates; no paid access or broker operations.

- B5-023 — YEL-TERMINAL-059 — Analyst consensus dispersion and coverage history (Extend); Preserve provider rights, as-of date, contributor count where disclosed, units, rating scales and unavailable fields. Candidate sources: Finnhub; Financial Modeling Prep; Alpha Vantage. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Finnhub, Financial Modeling Prep, Alpha Vantage.
- B5-027 — YEL-TERMINAL-060 — ETF and fund flows and assets-under-management analytics (New); Use dated reported net assets/shares and permitted estimated flows; separate market return from subscriptions/redemptions; coverage limitations. Candidate sources: SEC Form N-PORT; Financial Modeling Prep; Finnhub. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Financial Modeling Prep, Finnhub.
- B5-028 — YEL-EQUITY-005 — ETF holdings, sector weights and issuer exposure consistency (Extend); Align publication lag, fund share class, cash/derivatives, weighting, currency and source of holdings; no real-time claim. Candidate sources: SEC Form N-PORT; Financial Modeling Prep; Finnhub. Candidate functionality; no full feature/endpoint verification or production activation. Restricted/deferred provider(s): Financial Modeling Prep, Finnhub.
- B5-036 — YEL-EQUITY-011 — CFTC trader category positioning history (Extend); Support seven official COT variants, disaggregated and financial futures categories; never sum overlapping futures-only/combined reports. Candidate sources: CFTC. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-037 — YEL-EQUITY-011 — Futures positioning concentration and percentiles (Extend); Calculate net/gross position share and historical percentiles by contract/category and release vintage; no inference of individual traders. Candidate sources: CFTC. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.
- B5-045 — YEL-EQUITY-010 — SEC fails-to-deliver outstanding balance analytics (Extend); Use published aggregate outstanding FTD balances, not daily new failures or short positions; preserve revisions and missing dates. Candidate sources: SEC bulk; FINRA. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-048 — YEL-TERMINAL-065 — Fund census and operating structure intelligence (New); Use public Form N-CEN reporting of fund structure and service providers, with dates and scope; distinct from periodic portfolio positions. Candidate sources: SEC bulk; SEC Form N-CEN. Candidate functionality; no full feature/endpoint verification or production activation.
- B5-063 — YEL-EQUITY-011 — CFTC positioning and commodity macro triangulation (Extend); Combine aggregate positioning with official energy/commodity indicators and reporting dates; no exact timing or predictive guarantee. Candidate sources: CFTC; EIA; World Bank Pink Sheet. Candidate functionality; no full feature/endpoint verification or production activation. OpenFIGI/CFTC bounded sample evidence only where applicable, run 46094182971.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
Explicit SEC 13F and insider forms 3/4/5 and N-PORT; source publication lag, issuer/security mapping and no claims of real-time holdings; government contracts via SAM and USAspending.


## Final Batch 6/7 owner-approved reconciliation
- YEL-EQUITY-025 (B6-010): Government award/recipient and modification timeline — Join official award IDs and recipient identifiers; distinguish obligations, outlays, ceiling and reported revenue; preserve amendments. Sources: USAspending; SAM.gov; SEC EDGAR; GLEIF.
- YEL-EQUITY-034 (B6-024): Sanctions-list deltas and entity matching — Track list authority, date, aliases and identifiers with human review; no name-only sanctions decision. Sources: OFAC; GLEIF.
