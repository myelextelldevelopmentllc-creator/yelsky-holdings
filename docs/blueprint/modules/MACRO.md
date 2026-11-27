# Global macro

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-MACRO-001 | Country profiles | Planned / unverified |
| YEL-MACRO-002 | Country comparison | Planned / unverified |
| YEL-MACRO-003 | Economic screening | Planned / unverified |
| YEL-MACRO-004 | GDP | Partial / repo evidence; untested |
| YEL-MACRO-005 | Inflation CPI PPI | Partial / repo evidence; untested |
| YEL-MACRO-006 | Employment | Partial / repo evidence; untested |
| YEL-MACRO-007 | Central banks | Planned / unverified |
| YEL-MACRO-008 | Interest rates | Partial / repo evidence; untested |
| YEL-MACRO-009 | Yield curves | Planned / unverified |
| YEL-MACRO-010 | Sovereign debt | Planned / unverified |
| YEL-MACRO-011 | Fiscal health | Planned / unverified |
| YEL-MACRO-012 | Trade | Planned / unverified |
| YEL-MACRO-013 | FX | Planned / unverified |
| YEL-MACRO-014 | FDI | Planned / unverified |
| YEL-MACRO-015 | Demographics | Planned / unverified |
| YEL-MACRO-016 | Productivity | Planned / unverified |
| YEL-MACRO-017 | Reserves | Planned / unverified |
| YEL-MACRO-018 | Balance of payments | Planned / unverified |
| YEL-MACRO-019 | Recession indicators | Planned / unverified |
| YEL-MACRO-020 | Financial crisis indicators | Planned / unverified |
| YEL-MACRO-021 | Governance and political risk | Planned / unverified |
| YEL-MACRO-022 | Forecasts | Planned / unverified |
| YEL-MACRO-023 | Sanctions | Planned / unverified |
| YEL-MACRO-024 | Tariffs | Planned / unverified |
| YEL-MACRO-025 | Energy dependence | Planned / unverified |
| YEL-MACRO-026 | Emerging markets | Planned / unverified |
| YEL-MACRO-027 | Economic cycles | Planned / unverified |
| YEL-MACRO-028 | Investment attractiveness | Planned / unverified |
| YEL-MACRO-029 | Housing | Planned / unverified |
| YEL-MACRO-030 | Construction | Planned / unverified |
| YEL-MACRO-031 | Consumer sentiment | Planned / unverified |
| YEL-MACRO-032 | Money supply | Planned / unverified |
| YEL-MACRO-033 | Commodity reference prices | Planned / unverified |
| YEL-MACRO-034 | Oil inventories | Partial / repo evidence; untested |
| YEL-MACRO-035 | Economic calendar | Planned / unverified |
| YEL-MACRO-036 | Economic vintages | Planned / unverified |
| YEL-MACRO-037 | Country scoring | Planned / unverified |
| YEL-MACRO-038 | Sector sensitivity | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-MACRO-020 | Systemic financial stress monitor | Existing ID — expanded scope, status unchanged |
| YEL-MACRO-039 | Repo market monitor | New — planned / unverified |
| YEL-MACRO-040 | Primary dealer positioning | New — planned / unverified |
| YEL-MACRO-007 | Central bank liquidity analysis | Existing ID — expanded scope, status unchanged |
| YEL-MACRO-041 | Credit cycle dashboard | New — planned / unverified |
| YEL-MACRO-023 | Entity sanctions screening | Existing ID — expanded scope, status unchanged |
| YEL-MACRO-042 | Trade value-added analysis | New — planned / unverified |
| YEL-MACRO-043 | Import dependency scoring | New — planned / unverified |
| YEL-MACRO-044 | Export concentration scoring | New — planned / unverified |
| YEL-MACRO-045 | Industrial production proxy | New — planned / unverified |
| YEL-MACRO-046 | Regional wage pressure | New — planned / unverified |

## Global monitoring expansion — proposed

- YEL-MACRO-047 — Global economic activity and leading indicator monitor: Show source index, region, frequency, baseline, release date and vintage; distinguish US from global and trend from growth.
- YEL-MACRO-048 — Global supply chain pressure and trade nowcast monitor: Compare separately sourced pressure indices, shipping proxies and official trade; distinguish nowcast from confirmed data.
- YEL-MACRO-049 — Policy uncertainty and geopolitical risk index monitor: Show text-based indices with methodology, geography, cadence and vintage; not direct probability of conflict.
- YEL-MACRO-025 — extended scope: Country energy self-sufficiency, electricity mix, import reliance and fuel dependence.
- YEL-MACRO-034 — extended scope: Expand oil inventories to dated petroleum balances and natural gas storage with source-defined units and geography.
- YEL-MACRO-033 — extended scope: Global food, energy, industrial metals and agricultural reference price baskets, not licensed real-time futures.
- YEL-MACRO-020 — extended scope: Financial conditions and market stress monitor; optional licensed historical implied volatility.
See [Global monitoring plan](../GLOBAL_MONITORING_PLAN.md).

## NASA expansion — approved scope; implementation pending

- YEL-MACRO-050 — Satellite-derived regional economic activity index (new ID): Aggregate QA-filtered monthly radiance over stable regions, normalize seasonal and coverage effects, compare out-of-sample with GDP or independent activity data; do not call radiance GDP.
- YEL-MACRO-045 — Regional industrial activity proxy (expanded scope): Validate against independent industrial output and demand series; account for seasonality and lighting/pollution changes; no plant-specific output inference.
See [NASA capability plan](../NASA_CAPABILITY_PLAN.md).

## EIA approved scope
- MACRO-033: matched-unit energy spreads and illustrative refining margins.
- MACRO-034: seasonal inventory deviations with historical vintages.
- MACRO-051: household energy affordability, matched aggregate survey and income definitions.
- MACRO-052: forecast revisions and accuracy, horizon/edition and actual vintage.
- MACRO-053: energy intensity and efficiency comparisons with consistent denominators.
- MACRO-043: petroleum import composition and concentration.
- MACRO-035: EIA release/revision calendar.
- MACRO-045: out-of-sample energy demand nowcast validation.
See [EIA approved capabilities](../EIA_APPROVED_CAPABILITIES.md) for permanent IDs, acceptance criteria, licensing and bulk ingestion gates.
