# Valuation and deals

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-DEALS-001 | DCF | Partial / repo evidence; untested |
| YEL-DEALS-002 | Relative valuation | Partial / repo evidence; untested |
| YEL-DEALS-003 | LBO | Planned / unverified |
| YEL-DEALS-004 | Sum of parts | Planned / unverified |
| YEL-DEALS-005 | WACC | Planned / unverified |
| YEL-DEALS-006 | Trading comparables | Partial / repo evidence; untested |
| YEL-DEALS-007 | Precedent transactions | Planned / unverified |
| YEL-DEALS-008 | M&A tracker | Planned / unverified |
| YEL-DEALS-009 | IPO tracker | Planned / unverified |
| YEL-DEALS-010 | Secondary offerings | Planned / unverified |
| YEL-DEALS-011 | Buybacks | Planned / unverified |
| YEL-DEALS-012 | Sensitivity tables | Partial / repo evidence; untested |
| YEL-DEALS-013 | IRR | Planned / unverified |
| YEL-DEALS-014 | MOIC | Planned / unverified |
| YEL-DEALS-015 | Deal participants | Planned / unverified |
| YEL-DEALS-016 | League tables where available | Planned / unverified |
| YEL-DEALS-017 | Capital structure | Planned / unverified |
| YEL-DEALS-018 | Bond search | Planned / unverified |
| YEL-DEALS-019 | Yield to maturity | Planned / unverified |
| YEL-DEALS-020 | Duration | Planned / unverified |
| YEL-DEALS-021 | Convexity | Planned / unverified |
| YEL-DEALS-022 | Internal credit scoring | Planned / unverified |
| YEL-DEALS-023 | Interest coverage | Planned / unverified |
| YEL-DEALS-024 | Refinancing risk | Planned / unverified |
| YEL-DEALS-025 | Credit spreads | Planned / unverified |
| YEL-DEALS-026 | Covenant extraction | Planned / unverified |
| YEL-DEALS-027 | Treasuries | Planned / unverified |
| YEL-DEALS-028 | Municipal disclosures | Planned / unverified |
| YEL-DEALS-029 | Default indicators | Planned / unverified |

## OpenFIGI owner-approved scope
- YEL-DEALS-018 — Mortgage-backed securities (Extend): Validate mortgage taxonomy, maturity filters and permitted IDs; distinct pool/tranche; no collateral or cash-flow inference.
- YEL-DEALS-018 — Municipal bond discovery (Extend): Use supported stateCode and municipal taxonomy; corroborate issuer/state; no completeness claim.
- YEL-DEALS-018 — Fixed-income discovery (Extend): Use supported coupon/maturity filters; inputs not guaranteed outputs; independent terms and price sources.
- YEL-DEALS-017 — Syndicated loan identification (Extend): Probe permitted loan taxonomy/IDs where available; distinguish tranches/refinancings; terms independently sourced.
See [approved map](../OPENFIGI_APPROVED_PROPOSAL_MAP.csv); live entitlement and runtime pending.

## Companies House owner-approved scope
- YEL-DEALS-030 — Corporate Charges Explorer (New).
- YEL-DEALS-022 — Private company credit risk (Extend).
- YEL-DEALS-030 — Real-time charge alerts (Extend).
See [approved map](../COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. REST bounded sample and one stream connection authenticated; wider entitlement, privacy rights and runtime remain gated.

## EDINET owner-approved scope
- YEL-DEALS-031 — Tender Offer Intelligence (New).
- YEL-DEALS-010 — Securities offerings and capital raising (Extend).
- YEL-DEALS-011 — Share repurchase disclosures (Extend).
See [approved map](../EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Six requests verified, document containers only; English format, detailed form-code coverage, rights and runtime remain gated.

## Open DART owner-approved scope
- YEL-DEALS-032 — Capital Proceeds Tracker (New).
- YEL-DEALS-033 — Corporate Restructuring Intelligence (New).
- YEL-DEALS-034 — Contingent Capital Intelligence (New).
- YEL-DEALS-011 — Treasury Stock Intelligence (Extend).
- YEL-DEALS-008 — Business acquisitions and disposals (Extend).
- YEL-DEALS-029 — Default and rehabilitation alerts (Extend).
- YEL-DEALS-010 — Equity and debt registration statements (Extend).
- YEL-DEALS-010 — Depositary receipt issuance (Extend).
- YEL-DEALS-017 — Put-back options and asset transactions (Extend).
See [approved map](../OPEN_DART_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Eight sample requests passed; full endpoint, bulk, data rights and runtime remain gated.

## FINRA owner-approved scope
- YEL-DEALS-035 — Fixed Income Market Monitor (New).
- YEL-DEALS-036 — Securitized Products Intelligence (New).
- YEL-DEALS-036 — Mortgage-Backed Securities Dashboard (Extend).
- YEL-DEALS-036 — Structured Credit Intelligence (Extend).
- YEL-DEALS-035 — Rule 144A Market Intelligence (Extend).
- YEL-DEALS-035 — Corporate debt market breadth (Extend).
- YEL-DEALS-035 — Corporate debt market sentiment (Extend).
- YEL-DEALS-035 — Agency debt market breadth and sentiment (Extend).
- YEL-DEALS-027 — Treasury daily and monthly trading aggregates (Extend).
- YEL-DEALS-027 — Treasury dealer-to-customer trading analysis (Extend).
- YEL-DEALS-035 — Corporate and agency capped trading volume (Extend).
- YEL-DEALS-036 — Agency TBA pricing (Extend).
- YEL-DEALS-036 — Agency mortgage pool pricing (Extend).
- YEL-DEALS-036 — Adjustable-rate and hybrid MBS pricing (Extend).
- YEL-DEALS-036 — Agency and non-agency CMO pricing by vintage (Extend).
- YEL-DEALS-036 — Commercial mortgage-backed securities pricing (Extend).
- YEL-DEALS-036 — Asset-backed securities pricing (Extend).
- YEL-DEALS-036 — CBO, CDO and CLO pricing (Extend).
- YEL-DEALS-036 — Securitized product trading activity (Extend).
- YEL-DEALS-036 — Securitized product credit-quality segmentation (Extend).
- YEL-DEALS-036 — Securitized product volume and data corrections (Extend).
See [approved map](../FINRA_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria. Seven requests passed, five sampled datasets only. Authorized noncommercial research only; no paid fallback or upgrade, proposed 1 GB/month local cap, rights and runtime metering pending.
