# Final acquisition owner-approved scope
All 33 proposals approved. Eight new permanent requirements, 25 extensions; 528 total feature and coverage rows, 223 source/access rows, 57 distinct data references. Four originally proposed standalone items consolidated into existing risk, quality and exposure requirements (B6-009, B6-012, B6-023, B7-008). No original feature rows changed. See [approved scope and evidence](FINAL_ACQUISITION_APPROVED.md) and [mapping](FINAL_ACQUISITION_APPROVED_MAP.csv). No production activation or paid access.

## Duplicate resolution
B6-009 extends stablecoin monitor, risk stress/liquidity and quality; B6-012 extends government exposure, revenue dependency and contract value; B6-023 extends geographic concentration, contagion and climate scenarios; B7-008 extends commodity and weather sensitivity. These retain every approved capability without redundant standalone requirements. B6-001 also extends identifier mapping; B7-009 also extends economic calendar. New requirements: DIGITAL-006 to 008, INTEL-049 to 050, MACRO-072 to 074. Source mapping is candidate-only; original provider gates remain. 

## Approved scope
- B6-001 → YEL-DIGITAL-001; YEL-CORE-005: Match asset IDs/network/contract and quote time/currency; distinguish wrapped assets and symbol collisions; show disagreement, no automatic merge.
- B6-002 → YEL-DIGITAL-006: Compare documented spot venue volume, coverage, reported vs adjusted methodologies and concentration; no claim of execution quality without evidence.
- B6-003 → YEL-DIGITAL-007: Link chain, pool and token identifiers; distinguish reserves from TVL and quote from trades; OHLC intervals, liquidity and stale prices; no swap/order operations.
- B6-004 → YEL-DIGITAL-003: Normalize chain, protocol, time, currency, inclusion and duplicate collateral; disclose double counting.
- B6-005 → YEL-DIGITAL-002: Separate chain balances and bridged supply; define peg currency, quote window and deviation; no redemption guarantee.
- B6-006 → YEL-DIGITAL-004: Separate gross fees, protocol revenue and incentives; align periods and methodology.
- B6-007 → YEL-DIGITAL-005: Define circulating market-cap denominator, excluded assets and vintage; compare source disagreement.
- B6-008 → YEL-DIGITAL-008: Distinguish circulating/total/max supply, FDV assumption and evidenced unlock schedules; no guessed dates.
- B6-009 → YEL-DIGITAL-002; YEL-RISK-005; YEL-RISK-021; YEL-CORE-010: Validate gaps and stale observations; hypothetical depeg and liquidity shocks with sensitivity and no execution; extends existing risk and quality engines.
- B6-010 → YEL-INTEL-016; YEL-EQUITY-025: Join official award IDs and recipient identifiers; distinguish obligations, outlays, ceiling and reported revenue; preserve amendments.
- B6-011 → YEL-INTEL-049: Track public notices, NAICS, agency, deadlines, status and amendments; no bidding, private entity data or write endpoints.
- B6-012 → YEL-EXPOSURE-014; YEL-EXPOSURE-006; YEL-EXPOSURE-008: Use disclosed revenue denominator, award obligations, period and recipient confidence; avoid treating awards as sales.
- B6-013 → YEL-INTEL-042: Aggregate awards and amendments by agency, recipient, program and period; separate grants/contracts.
- B6-014 → YEL-MACRO-072: Distinguish budget authority, obligations and outlays; reconcile fiscal years, accounts and agency definitions.
- B6-015 → YEL-INTEL-018: Aggregate committee filings, cycle, amendments and independent expenditures; no individual donor targeting or solicitation.
- B6-016 → YEL-INTEL-022: Map event/product/firm identifiers, recall class, dates and coverage; no unsupported attribution.
- B6-017 → YEL-INTEL-024: Link official application, product and trial identifiers where documented; no assumption that a trial implies approval.
- B6-018 → YEL-INTEL-023: Track public phase, recruitment status, sponsor, endpoints and reported outcomes; no personal data or medical advice.
- B6-019 → YEL-INTEL-050: Separate duplicate/revised reports and event types; counts not incidence or causality; no patient identifiers.
- B6-020 → YEL-INTEL-020: Match public facility/company identifiers and program dates; inspections, violations and enforcement distinct; no liability conclusion.
- B6-021 → YEL-INTEL-021: Use inspection/citation dates, industry codes and appropriate denominators; no personal injury details.
- B6-022 → YEL-INTEL-029: Use aggregate geography, program, date and assistance type; no survivor data or inference of damages.
- B6-023 → YEL-EXPOSURE-009; YEL-EXPOSURE-016; YEL-EXPOSURE-033: Use historical aggregate regional conditions and disclosed footprint; scenario ranges not specific facility vulnerability or live targeting.
- B6-024 → YEL-MACRO-023; YEL-EQUITY-034: Track list authority, date, aliases and identifiers with human review; no name-only sanctions decision.
- B7-001 → YEL-INTEL-027; YEL-INTEL-035: Compare official observed yields and dated satellite proxies with held-out regions and uncertainty; preserve units and suppressed values.
- B7-002 → YEL-INTEL-027: Separate stocks, flows, counts and units, geography and reporting lag.
- B7-003 → YEL-MACRO-033: Label geography, grade, currency, units and release dates; reference vs traded prices distinct.
- B7-004 → YEL-MACRO-073: Compute stocks-to-use from consistent PSD definitions, marketing year and forecast vintage; distinguish revised vs original and missing cells.
- B7-005 → YEL-MACRO-074: Compare reported sales, outstanding commitments and shipments on matched commodity, destination and marketing year; no inferred cargo.
- B7-006 → YEL-MACRO-012; YEL-MACRO-043: Align GATS commodity codes, partner geography, value/volume and mirror data; avoid inconsistent denominators.
- B7-007 → YEL-INTEL-027; YEL-MACRO-070: Use aggregate survey weights, farm type, region, year and uncertainty; distinguish land value from business balance sheet.
- B7-008 → YEL-EXPOSURE-011; YEL-EXPOSURE-030: Join historical aggregate weather, commodity and farm-cost data with disclosed exposure and scenario assumptions; no causal or loss guarantee.
- B7-009 → YEL-CORE-012; YEL-MACRO-035: Record release timestamp, vintage, revisions, source and suppression flags; no imputation as actual.

## Validation and access
Prior Batch 6/7 evidence in FINAL_ACQUISITION_BATCHES_6_7.md; follow-up diagnostic evidence will be appended only after logs are checked. No full app CI, no deployment, no new source or credential needed. No paid provider subscriptions, upgrades or overages. Use synthetic fixtures while endpoint rights are unresolved.


## Follow-up diagnostics — run 46101736424 (Batch 6 before USDA)
- Tiingo: Follow-up run 46101736424 job 140845486599: HTTP 200 documented /api/test/ token-header response schema passed; Content-Type application/json added to match provider example. Auth-test success only, no pricing, fundamentals, retention, AI or commercial rights established. Earlier failures retained in notes.
- FEC: Follow-up run 46101736424 job 140845486792: HTTP 200 results and pagination validated for cycle=2024, office=president, per_page=1; corrected previous office=P HTTP 422. Shared gateway sample passed; committee/filing endpoints, statutory use restrictions and runtime pending.
- CoinGecko: Follow-up run 46101736424 job 140845486855: ValueError again on documented Demo ping with header; no HTTP status captured. Cause not established; inspect credential formatting without logging, then bounded auth test; do not assume invalid key or plan. No market data or paid requests.
- USDA NASS bulk: Follow-up run 46101736424 job 140845521800: alternate official data.nass.usda.gov/datasets/ returned HTTP 301; redirects intentionally blocked. Web documentation independently shows redirect to www-origin.nass.usda.gov/datasets inaccessible through web fetch; official Quick Stats page documents weekday bulk files and release JSON. No archive downloaded or runner access claim.
- USDA ERS ARMS: Follow-up run 46101736424 job 140845521804: /arms/year HTTP 200 JSON envelope with data/message/errors/status/info fields; expected record schema not validated. Do not claim successful data or auth until documented shape/error semantics verified. ERS also documents bulk files.
- USDA FAS Open Data: Official FAS portal documents base https://api.fas.usda.gov, API.Data.Gov credential, ESR/GATS/PSD families; PSD Online official free downloadable commodity files are alternative. No runner data probe or bulk download in follow-up.
- api.data.gov: Follow-up run 46101736424: OpenFEC bounded corrected query HTTP 200 schema pass; ERS HTTP 200 envelope schema mismatch; previous FDA bounded sample passed. SAM uses separate key.
Official references: https://www.tiingo.com/documentation/general/connecting ; https://github.com/fecgov/openFEC/blob/develop/endpoints_walk.py (office=president example); https://support.coingecko.com/articles/9471335603-user-guide-how-to-sign-up-for-coingecko-demo-api-and-generate-an-api-key ; https://www.nass.usda.gov/Quick_Stats/ ; https://www.ers.usda.gov/developer/data-apis/arms-data-api ; https://apps.fas.usda.gov/opendatawebv2/ ; https://fas.usda.gov/psdonline . Each check one bounded request, 512 KiB cap, no redirects/retries or raw payload/secret logs. Workflow success means execution completed, not every endpoint passed. Historical evidence retained. No provider charges incurred by documented free-only probes; no paid fallback authorized. CoinGecko and USDA access remain deferred pending further diagnostics; no blocker to blueprint review. Full application CI and implementation not claimed.
