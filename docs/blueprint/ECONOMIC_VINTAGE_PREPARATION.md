# Stage 3 offline economic vintage preparation

Scope: YEL-MACRO-001/002/003/036 and supporting CORE-009/010/012 contracts; no status promotion, new IDs, production activation or YEL-MACRO-037 scoring. Based on main 316de45966a79a4ad4036e28b963add9f4285529 and FOUNDATION_FIRST_90_DAY_PLAN.md. No shared registry or UI changes. Existing manual WDI import remains intact.

## Audit and contract

The current global economy JS workbench compares annual WDI imports; source update dates are not original release timestamps. The blueprint lists countries, economic_indicators, economic_observations and economic_vintages, but no production schema is introduced here. This isolated Python model tests a proposed contract before a canonical migration. It stores reviewed source-specific aliases with half-open validity intervals and explicit economy/territory/aggregate types; resolves them at period end, not from code length or names. No sovereignty inference. No comprehensive ISO registry or membership history is supplied; dated reference records and their knowledge-time evidence must be reviewed before integration.

Indicator definitions are versioned by source/dataset/code/version with explicit frequency, unit, decimal scale, basis and currency notation. No cross-series conversions, no forecasts, and no automatic fallback. Actual annual/quarterly observations require release time and first known time independently, with evidence references and a SHA-256-shaped evidence digest (not a verification of external bytes). UTC timestamps only after normalization. Date-only, unknown, embargoed and forecast release semantics need separate design; never convert a dataset update date into a release timestamp. Duplicate identical fixtures collapse; contradictory releases and definitions fail closed. Latest eligible release wins even if missing or withdrawn. The comparison reports a caller-defined cohort and missing/aggregate counts; it is not a rating, global universe, or percentile engine. The alias history is reviewed fixture input, not an as-of-known reference registry. Source data, timestamps and rights labels are synthetic assertions only, not a legal or authenticity check. No actual provider payloads accepted as authorized by this module.

## Provider audit reconciliation (existing evidence, no requests)

- WDI: manual import only; World Bank source row unverified for production; review exact indicator/third-party rights, geography metadata, retrieval and revision history. Do not treat WDI lastupdated as vintage.
- FRED/ALFRED: FRED bounded sample reported in final acquisition; ALFRED series-level access and archive rights not established. Exact series releases/revisions and original-source copyright needed.
- BEA: run 45934899614 sample GDP growth; 45935355716 catalog followed by 503. Catalog is not leaf entitlement. Preserve table/line and edition, review archives and precise release evidence.
- IMF/OECD/Eurostat: candidate coverage, no exact production clearance; require dataset structure/version, observation status flags, access, rights and release calendar.
- UN Comtrade: run 46017881854 four nonempty samples; services empty. Verify classification editions, reported vs estimated data, revised periods, exact free quota, attribution and redistribution.
- Companies House: run 45939207721 nine HTTP 200; PSC statements 404. Company registration is not exchange listing. Verify separate listing source and filing rights.
- EDINET: run 45942026150 list and four document containers verified, English/type 4 untested; content parsing, disclosure/withdrawal and rights remain gated.
- Open DART: run 45944282686 eight HTTP 200; seven application successes and corporate code ZIP container; bulk, leaf schema and rights remain unverified. Corporate code is not a canonical instrument.
- All source findings refer to existing approved capability audit files and DATA_SOURCE_REGISTRY.csv; no new rights, entitlement, activation, cost or coverage claim.

## Acceptance and remaining dependencies

Run python3 -m unittest discover -s tests -p test_economic_vintage_prep.py -v and the existing interface-check workflow (registry, Python, JS, Playwright). Tests use fictional data, no crisis or normal-period empirical validation. No new workflows, network calls, dependencies, API keys, database or deployment. Before any actual ingestion: reviewed dated country/territory and aggregate membership reference data; per-series rights/retention/redistribution and free budget enforcement; original release and local retrieval evidence; Stage 1/2 canonical identity/accounting/temporal gates; reversible integration and parity. International issuer pilot one jurisdiction at a time. Sovereign/economic/currency/recession scores separately gated by point-in-time crisis and held-out normal-period validation, cohort/missingness methodology, and owner review. No world coverage claim.
