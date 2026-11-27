# Corporate exposure

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-EXPOSURE-001 | Supplier-left customer-right graph | Planned / unverified |
| YEL-EXPOSURE-002 | Focal company center | Planned / unverified |
| YEL-EXPOSURE-003 | Competitors below | Planned / unverified |
| YEL-EXPOSURE-004 | Multi-tier expansion | Planned / unverified |
| YEL-EXPOSURE-005 | Relationship evidence | Planned / unverified |
| YEL-EXPOSURE-006 | Revenue dependency | Planned / unverified |
| YEL-EXPOSURE-007 | Procurement dependency | Planned / unverified |
| YEL-EXPOSURE-008 | Contract value and duration | Planned / unverified |
| YEL-EXPOSURE-009 | Geographic concentration | Planned / unverified |
| YEL-EXPOSURE-010 | Single-source dependencies | Planned / unverified |
| YEL-EXPOSURE-011 | Commodity exposure | Planned / unverified |
| YEL-EXPOSURE-012 | Currency exposure | Planned / unverified |
| YEL-EXPOSURE-013 | Transport exposure | Planned / unverified |
| YEL-EXPOSURE-014 | Government exposure | Planned / unverified |
| YEL-EXPOSURE-015 | Regulatory exposure | Planned / unverified |
| YEL-EXPOSURE-016 | Contagion scenarios | Planned / unverified |
| YEL-EXPOSURE-017 | Historical graph snapshots | Planned / unverified |
| YEL-EXPOSURE-018 | Relationship screener | Planned / unverified |
| YEL-EXPOSURE-019 | Graph and table modes | Planned / unverified |
| YEL-EXPOSURE-020 | Metric-driven node colors | Planned / unverified |
| YEL-EXPOSURE-021 | Exposure-weighted edges | Planned / unverified |
| YEL-EXPOSURE-022 | Date selector | Planned / unverified |
| YEL-EXPOSURE-023 | Filters and sorting | Planned / unverified |
| YEL-EXPOSURE-024 | Graph export | Planned / unverified |
| YEL-EXPOSURE-025 | Company comparison | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-EXPOSURE-026 | Global input-output model | New — planned / unverified |
| YEL-EXPOSURE-027 | Industry dependency matrix | New — planned / unverified |
| YEL-EXPOSURE-016 | Economic shock transmission | Existing ID — expanded scope, status unchanged |
| YEL-EXPOSURE-028 | Tariff impact simulator | New — planned / unverified |
| YEL-EXPOSURE-011 | Indirect commodity exposure | Existing ID — expanded scope, status unchanged |
| YEL-EXPOSURE-029 | Critical mineral dependency | New — planned / unverified |
| YEL-EXPOSURE-009 | Corporate regional exposure analysis | Existing ID — expanded scope, status unchanged |

## Global monitoring expansion — proposed

- YEL-EXPOSURE-030 — Weather and energy sensitivity scenarios: Join dated regional aggregates with disclosed company footprint and input dependencies; scenario assumptions editable; no inferred asset losses or unsupported causal claims.
See [Global monitoring plan](../GLOBAL_MONITORING_PLAN.md).

## NASA expansion — approved scope; implementation pending

- YEL-EXPOSURE-030 — Climate-related corporate exposure analysis (expanded scope): Link dated aggregate hazards to disclosed regional footprint; compare scenarios and uncertainty; distinguish presence from financial loss and do not fabricate sites.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## EIA approved scope
- EXPOSURE-030: publisher-defined energy scenario comparison laboratory, separate forecasts, scenarios and actuals.
See [EIA approved capabilities](../EIA_APPROVED_CAPABILITIES.md) for permanent IDs, acceptance criteria, licensing and bulk ingestion gates.

## BEA approved specifications
- YEL-EXPOSURE-027 — Industry input-cost and value-added structure (Extend existing): Input share by energy/materials/services, labor compensation and gross operating surplus; compatible current-dollar denominator; not corporate margin. Gross operating surplus is not EBIT.
- YEL-EXPOSURE-026 — US supply-use and domestic/import requirements explorer (Extend existing): Preserve commodity/industry axis, producer/purchaser basis, before/after redefinitions, matrix vintage, domestic vs total requirements; reconcile totals. Validate axes and published totals within stated rounding tolerance.
- YEL-EXPOSURE-016 — Supply-chain demand shock and upstream propagation (Extend existing): Use compatible square coefficient matrix, solve (I-A)x=d with conditioning checks; direct/indirect separately; fixed-coefficient scenario not forecast; no firm linkage inferred. Synthetic fixture A=[[0.2,0.1],[0.3,0.2]], d=[100,0]; verify residual, direct/indirect split; reject ill-conditioned matrix.
- YEL-MACRO-043 — Industry import reliance and supply concentration (Extend existing): Use appropriate import-use denominators and residual; no claim national I-O identifies a foreign supplier or bilateral origin; supplement UN Comtrade as appropriate. Unknown share explicit; national I-O cannot establish partner origin.
- YEL-MACRO-014 — US inbound/outbound investment and affiliate footprint (Extend existing): Separate position, flow and income from affiliate activities; inward/outward and immediate/ultimate owner as published; no company-level inference. FDI positions/flows/income distinct from operating activity.
- YEL-EXPOSURE-031 — Multinational activity and overseas operating exposure (New permanent ID): Aggregate affiliate sales, jobs, capex, value added, R&D and trade by geography/industry; ownership and residence definitions; confidentiality suppression honored. Flag discontinued AMNE fields, ownership threshold and publication lag; no suppression reconstruction.
- YEL-MACRO-012 — Cross-border services and affiliate delivery specialization (Extend existing): Cross-border exports/imports separately from affiliate sales; partner and service classification, affiliated/unaffiliated; no double counting. No overlap double counting across modes of supply.
See [BEA approved capabilities](../BEA_APPROVED_CAPABILITIES.md); no runtime or entitlement claims.

## UN Comtrade owner-approved scope
- YEL-EXPOSURE-032 — Country-to-Country Trade Dependency Graph (New).
- YEL-EXPOSURE-011 — Commodity Supply Chain Mapping (Extend).
- YEL-EXPOSURE-029 — Critical Mineral Trade Dependencies (Extend).
- YEL-EXPOSURE-011 — Semiconductor Trade Intelligence (Extend).
- YEL-EXPOSURE-011 — Agricultural Trade Intelligence (Extend).
- YEL-EXPOSURE-009 — Supplier Country Diversification (Extend).
- YEL-EXPOSURE-016 — Trade Disruption Scenario Modeling (Extend).
- YEL-EXPOSURE-028 — Tariff Exposure Estimation (Extend).
- YEL-EXPOSURE-013 — Transport Mode Analysis (Extend).
See [approved map](../COMTRADE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Five HTTP 200; four nonempty samples, annual services empty. Country-level evidence only; free access with attribution, no raw external redistribution, no paid fallback or upgrade; runtime quota enforcement and remaining data/rights pending.

## Free API batch 1 owner-approved scope
- YEL-EXPOSURE-030 — Heating and Cooling Degree Day Analysis (NOAA, Extend).
See [approved map](../FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_1_CAPABILITY_AUDIT.md) for source-specific rights and test limits. Six providers passed bounded verification; USDA missing, deferred until last. No paid access, production activation or quota enforcement claim.

## Free API batch 2 owner-approved scope
- YEL-EXPOSURE-033 — Climate Scenario and Ensemble Risk Explorer (Copernicus Climate Data Store (ERA5), New, P2).
- YEL-EXPOSURE-030 — Climate-Adjusted Sector and Regional Exposure (Copernicus Climate Data Store (ERA5), Extend, P2).

See [approved map](../FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_2_CAPABILITY_AUDIT.md) for source rights and bounded evidence. Free-only; no paid fallback or production activation; all dataset rights and runtime gates retained.

## Free API batch 3 owner-approved scope
- Related: YEL-EXPOSURE-015 ↔ YEL-INTEL-014 — Antitrust and Competition Litigation Monitor.
- YEL-EXPOSURE-015 — Corporate Legal Catalyst and Risk Signals (CourtListener, Extend, P2).
- YEL-EXPOSURE-030 — Electricity Cost Sensitivity and Hedging Scenario Inputs (Grid Status hosted API, Extend, P2).
- YEL-EXPOSURE-030 — Regional Electricity Price Shock Exposure (ENTSO-E, Extend, P2). Access deferred.
- YEL-EXPOSURE-030 — PJM Internal Electricity Cost Exposure Scenarios (PJM Data Miner, Extend, P2). Access deferred.

See [approved map](../FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria and [audit](../FREE_API_BATCH_3_CAPABILITY_AUDIT.md) for provider-specific evidence and rights. No paid access or production activation; PJM raw and derived data internal-only; ENTSO-E and PJM deferred; exact dataset rights and runtime enforcement gated.
