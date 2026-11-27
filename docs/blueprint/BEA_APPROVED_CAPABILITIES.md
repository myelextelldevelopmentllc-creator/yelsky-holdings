# BEA owner-approved implementation specifications
Owner approved all 22 proposals 2026-11-26. Baseline 2d07486483a68aed8df831bcd1b0d6f9e4431992; audit PR #40 metadata discovery [run 45935355716](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45935355716): catalog matched all 13 datasets, subsequent parameter request returned HTTP 503; overall failed. Earlier main [run 45934899614](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45934899614) passed catalog and one NIPA T10101 annual 2024 GDP growth sample. No entitlement claim for other tables. Audit documents and existing discovery workflow incorporated from PR #40; this specification supersedes its proposal-only content if merged. Full leaf-level discovery remains incomplete; rerun only after service recovery, manually on main, not repeated retries. No gate bypass.

## Deduplication and acceptance
14 extensions reuse existing primary IDs; 8 new permanent IDs for distinct standalone research functions. Related IDs are dependencies/integration points, not duplicate implementations. All 424 old feature rows and 184 source rows retained unchanged; existing coverage enriched. 21 additional public dataset/access records (including Federal Reserve Z.1); 432 features, 205 sources, 54 credential/contact references. No new credentials or paid services. [Approved mapping](BEA_APPROVED_PROPOSAL_MAP.csv) is authoritative for per-capability acceptance and dataset families.

| Capability | Primary ID | Decision | Phase |
|---|---|---|---|
| PCE inflation and spending decomposition | YEL-MACRO-005 | Extend existing | Phase 2 |
| Corporate profit cycle and national income bridge | YEL-MACRO-054 | New permanent ID | Phase 2 |
| Household income, saving and purchasing power dashboard | YEL-MACRO-055 | New permanent ID | Phase 2 |
| Capital formation, depreciation and asset-age monitor | YEL-MACRO-056 | New permanent ID | Phase 3 |
| Industry GDP and output growth contribution monitor | YEL-MACRO-038 | Extend existing | Phase 2 |
| Industry input-cost and value-added structure | YEL-EXPOSURE-027 | Extend existing | Phase 3 |
| KLEMS productivity and growth attribution | YEL-MACRO-016 | Extend existing | Phase 3 |
| US supply-use and domestic/import requirements explorer | YEL-EXPOSURE-026 | Extend existing | Phase 3 |
| Supply-chain demand shock and upstream propagation | YEL-EXPOSURE-016 | Extend existing | Phase 3 |
| Industry import reliance and supply concentration | YEL-MACRO-043 | Extend existing | Phase 3 |
| Regional economic profiles and location comparison | YEL-MACRO-004 | Extend existing | Phase 2 |
| Regional real purchasing power and cost-of-living comparison | YEL-MACRO-057 | New permanent ID | Phase 2 |
| Regional industry specialization and growth decomposition | YEL-MACRO-058 | New permanent ID | Phase 2 |
| US inbound/outbound investment and affiliate footprint | YEL-MACRO-014 | Extend existing | Phase 4 |
| Multinational activity and overseas operating exposure | YEL-EXPOSURE-031 | New permanent ID | Phase 4 |
| New FDI establishment, acquisition and expansion monitor | YEL-MACRO-014 | Extend existing | Phase 4 |
| Cross-border services and affiliate delivery specialization | YEL-MACRO-012 | Extend existing | Phase 4 |
| External balance sheet and capital-flow reconciliation | YEL-MACRO-018 | Extend existing | Phase 4 |
| Economic release revisions and vintage comparison | YEL-MACRO-036 | Extend existing | Phase 1 |
| Special-sector satellite accounts library | YEL-MACRO-059 | New permanent ID | Phase 5 |
| Income distribution and experimental economic accounts | YEL-MACRO-060 | New permanent ID | Phase 5 |
| Integrated sector balance sheets and financial positions | YEL-MACRO-041 | Extend existing | Phase 5 |

## Source and rights contract
BEA API https://apps.bea.gov/API/docs/ ; API terms https://apps.bea.gov/api/_pdf/bea_api_tos.pdf ; government-data reuse https://www.bea.gov/help/faq/147 and citation https://www.bea.gov/index.php/help/faq/600 . Use public information where not otherwise restricted; preserve publisher/edition/table/line/URL and attribution; no endorsement, no raw credential-bearing logs. Third-party notices and individual artifact rights checked before display/export/AI; private respondent microdata and suppressed values excluded, no reconstruction. Public archives keyless; API reuse BEA_API_KEY. RIMS II paid, excluded. Federal Reserve Z.1 current integrated accounts https://www.federalreserve.gov/releases/z1/ and table descriptions https://www.federalreserve.gov/Releases/z1/current/html/table_desc_integrated.htm ; BEA no longer publishes these tables on its own website https://bea.gov/data/special-topics/integrated-macroeconomic-accounts . Fed table numbering changed June 11 2026; no assumption of identical series across revisions. Separate Fed rights and source review. All exact files and leaf endpoints must be verified before activation.

## Implementation sequencing and acceptance tests
Phase 1: bounded metadata discovery, versioned source manifest and rights gate; retain failed 503 evidence, do not rotate working key or hammer service. Existing proposed internal limits 20 requests/min, 20 MiB/min; no paid overage; cap each run, no automatic retries after service or authorization errors. Explicit metadata-only status; validate method, dataset, parameters and conditional values, then one finite typed observation per relevant table/line. API error body never logged. Store immutable raw fixture only if rights allow and redacted; retain last-good snapshot. API parser fixtures: HTTP 200 provider error, 503, 429, missing/oversized response, invalid units, duplicate row, suppression, revised observation. Public file fixtures: checksum, safe ZIP paths/expansion limits, CSV/XLSX schema and no macro execution, invalid file quarantine, atomic import and rollback. Normalize source ID/table/line, geography, industry/commodity classification, period, frequency, units/scale, current/real/index, seasonal and annual-rate basis, release/vintage, retrieved time and source notes. No lookahead: availability time unknown unless evidenced.

Phase 2: national income/PCE/profits, regional profiles and industry GDP. NIPA T10101 sole verified data sample; other exact tables require individual tests. Validate ratios, growth, contribution identities and compatible denominators, published rounding, missingness and revisions; cross-check public table and API on matching vintage where both available. UI panels show observation and release dates, lag, geography, coverage, source link and stale/unavailable states.

Phase 3: fixed assets, input-cost structure, KLEMS and national I-O. Validate matrix axes, classification, domestic vs total, valuation and benchmark vintage. For synthetic two-industry demand shock A=[[0.2,0.1],[0.3,0.2]], d=[100,0], solve (I-A)x=d; expected x=[131.14754098360656,49.18032786885246] within 1e-8 absolute tolerance, check residual and direct/indirect split. Reject incompatible dimensions, singular or ill-conditioned systems. No aggregating chained-dollar measures, treating gross output as GDP, using national matrices as local multipliers or claiming named suppliers.

Phase 4: MNE, FDI, services, ITA/IIP; verify actual table availability against https://www.bea.gov/data/discontinued-or-delayed-statistics and MNE archives https://www.bea.gov/international/amne1usdop/archives ; preserve ownership scope, geography and vintage, confidentiality suppression, stock/flow identities and distinct delivery modes. No inferred corporate relationships or deal prediction.

Phase 5: satellite accounts, distribution/household production, joint Z.1 accounts. Historical and experimental tags mandatory; no automatic current-series claim for discontinued arts, digital, tourism, small business, marine or space statistics. Use exact public archive editions; keep household production outside conventional GDP. Z.1 table mapping and balance-sheet identity tests; separate current from historical publication.

Cross-module: Macro panels, Exposure aggregate industry graph and scenario lab, Atlas geography only where validated, Brain evidence read-only; no widening private sync allowlist or legacy routes. No runtime work, migration, paid calls, automatic deployment or public release in this specification PR. Before release run source-specific tests, Python/JS baseline and legacy parity, verify coverage, rights, and zero paid overage. Review each phase separately.
