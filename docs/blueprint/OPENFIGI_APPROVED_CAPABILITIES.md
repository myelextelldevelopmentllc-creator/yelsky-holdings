# OpenFIGI owner-approved implementation specification

Owner approved all 22 named capabilities on 2026-11-26 ET. 22 owner-approved capabilities: 4 new permanent IDs, 18 extensions; 436 features, 205 source records, 54 credential/contact references. [Approved specification](OPENFIGI_APPROVED_CAPABILITIES.md) and [approved map](OPENFIGI_APPROVED_PROPOSAL_MAP.csv). Existing source/key reused; no paid access or production activation. PR #43 merged; older PR #42 overlaps and should not be merged separately. Live audit result unavailable.

## Deduplication
Four new IDs: instrument graph distinct from issuer graph; dedicated converter UI; bulk reconciliation workflow; derivatives explorer. Security master dashboard and earlier conflict queue consolidate under UI-027; earlier cross-listing explorer consolidates under EQUITY-037. Preserve all existing requirements and feature statuses. The approved map records acceptance criteria and dependencies.

1. **Instrument Intelligence** — YEL-EQUITY-037, New, P0. Represent instrument, composite and share-class FIGI separately; allow null parents and equal role IDs; distinguish ADR and issuer evidence.
2. **Universal Identifier Converter** — YEL-UI-028, New, P0. Typed authorized identifier to FIGI candidates; show no-match, error, ambiguity and provenance; no reverse proprietary-ID promise.
3. **Bulk Security Reconciliation** — YEL-CORE-020, New, P0. CSV/XLSX preview; explicit consent for external identifier submission; preserve row order and all candidates; report outcomes and cap results; no forced merges.
4. **Derivatives Contract Explorer** — YEL-TERMINAL-053, New, P1. Discover supported options/futures with validated strike, expiry and other filters; cursor and caps; no quotes, Greeks or open interest.
5. **Security Master Data Quality Dashboard** — YEL-UI-027, Extend, P1. Dedicated instrument quality and conflict queue; human review, reversible decision and evidence; missing/ambiguous counts; no silent merges.
6. **Ticker change continuity** — YEL-CORE-013, Extend, P0. Compare dated snapshots by FIGI; independently corroborate effective dates; new corporate actions may create new FIGIs.
7. **Duplicate exposure detection** — YEL-RISK-021, Extend, P0. Group proven share classes without collapsing distinct listings, ADRs or currencies; retain original gross/net positions.
8. **Historical instrument discovery** — YEL-CORE-004, Extend, P0. Explicit includeUnlistedEquities; distinguish unlisted from independently verified delisted; retrieval date is not historical effective date.
9. **International security classification** — YEL-CORE-002, Extend, P0. Version eight enums; supported venue/type/currency filters; retain unknowns; no fabricated MIC/exchange crosswalk.
10. **Portfolio import and resolution** — YEL-RISK-001, Extend, P0. Only send authorized public identifiers; quantities/account details local; retain original import; human review ambiguity.
11. **Preferred stocks and warrants** — YEL-CORE-002, Extend, P1. Validate taxonomy and samples of each type; distinct classes; issuer links only with independent evidence.
12. **Mortgage-backed securities** — YEL-DEALS-018, Extend, P1. Validate mortgage taxonomy, maturity filters and permitted IDs; distinct pool/tranche; no collateral or cash-flow inference.
13. **Municipal bond discovery** — YEL-DEALS-018, Extend, P1. Use supported stateCode and municipal taxonomy; corroborate issuer/state; no completeness claim.
14. **Fixed-income discovery** — YEL-DEALS-018, Extend, P1. Use supported coupon/maturity filters; inputs not guaranteed outputs; independent terms and price sources.
15. **Syndicated loan identification** — YEL-DEALS-017, Extend, P1. Probe permitted loan taxonomy/IDs where available; distinguish tranches/refinancings; terms independently sourced.
16. **Institutional holdings reconciliation** — YEL-EQUITY-002, Extend, P1. Join authorized disclosed identifiers with as-of evidence; retain unknowns and manager discretion; no holdings from FIGI.
17. **ETF constituent reconciliation** — YEL-EQUITY-005, Extend, P1. Map dated permitted holdings; preserve classes and unresolved weights; no holdings supplied by OpenFIGI.
18. **Currency and cryptocurrency identifiers** — YEL-CORE-005, Extend, P2. Measure coverage; distinguish pairs and tokens; no contract-address crosswalk or prices inferred.
19. **OTC derivative identification** — YEL-CORE-005, Extend, P2. Probe supported types; do not assume UPI coverage or OTC terms; unsupported state explicit.
20. **Global coverage monitor** — YEL-CORE-010, Extend, P1. Report dated sample counts, caps and gaps by venue/type; no complete-world-universe claim.
21. **Metadata change detection** — YEL-CORE-012, Extend, P1. Compare versioned observations and enum/schema hashes; no retroactive dates; retain raw only where rights allow.
22. **AI instrument identity resolution** — YEL-BRAIN-021, Extend, P1. Deterministic evidence and human approval; AI read-only; no restricted identifiers to external models; reversible decisions.

## Rights and implementation gates
[Official documentation](https://www.openfigi.com/api/documentation), [OpenAPI](https://www.openfigi.com/api/openapi-spec), [allocation rules](https://www.openfigi.com/about/allocation-rules), [terms](https://www.openfigi.com/docs/terms-of-service), [FAQ](https://www.openfigi.com/about/faq), checked 2026-11-26. FIGI identifiers public domain per terms; open symbology metadata MIT per FAQ. Third-party input identifiers separately licensed; no implied redistribution rights. Field-level approval before publication, export or external AI. Server-only credential; public authorized identifiers only; no raw data or secrets in logs. Key expiry unknown. No paid access, automatic deployment or keyless fallback after auth failure. Initial connector budget proposed 30 mapping/enum requests/min, <=20 jobs/request, shared <=5 search/filter/min, capped bytes/pages; obey provider rate headers, stop on auth/quota/service error. No inferred prices, ownership, effective dates, legal issuer links or complete historical universe.

## Execution order
1. Bounded credential probe; record actual results and gaps. 2. Pure response validation, checksum, ordered mapping outcomes and pagination fixtures. 3. Reversible entity/identifier schema after audit, with no destructive re-key. 4. Server-side adapter with quota and rights gates; asset-class sample tests. 5. Feature-flagged converter, reconciliation, instrument graph, derivatives and quality controls. 6. Portfolio/holdings/AI connections after evidence and regression tests. No runtime or live entitlement claim.

## Live sample verification — 2026-11-26 ET
[Run #2](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45937742158), job 140304749120, main commit f6166e89b716851c30689224f4de40c3a28e0c4a: independently inspected successful job logs. All 14 bounded calls returned HTTP 200. Schema shape, two ordered mapping jobs (known FIGI and IBM ticker with unlisted opt-in), authenticated mapping quota header 250, all eight enum catalogs, search/filter first and second pages, cursor validation, filter total and search/filter quota headers 20 passed. This supersedes prior pending live-sample status only. It does not establish every identifier type, asset class, filter combination, historical coverage, rights, production integration or application regression success. No new credentials or paid access.
