# QA notes for the 19 December 2026 candidate

[PR 234 at 3f84f29](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/tree/3f84f298b582c8581f8fcedc04959f6c795815e8) · [Replay instructions](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/3f84f298b582c8581f8fcedc04959f6c795815e8/docs/design/IG_REVIEW.md) · [Local browser evidence](README.md)

All observations are developer checks on synthetic inputs. Independent QA, owner release authority, and production verification remain open. The candidate changes no entitlement, Worker, registry or build workflow.

## Isolation and review

The early Playwright HTTPS glob missed some URLs with paths. Replayed the entire comparison with service workers blocked, local-only request handling, and an explicit mock for the macro series. Use this directory for evidence. It includes 71 main captures and 76 candidate captures. The two screens the owner reviewed at 1440 × 900 matched the original captures byte for byte. The expanded chart matched at all five sizes. At 1920 and wider, fields below the Equity chart use the new compact styling. The isolated rerun matched the second implementation's Equity and price captures at all five sizes.

| Chromium zoom | CSS viewport | Routes | Ctrl K and Escape | Document overflow |
|---|---|---:|---|---|
| 100% | 1440 × 813 | 17 | Passed | None |
| 125% | 1152 × 650 | 17 | Passed | None |
| 150% | 960 × 542 | 17 | Passed | None |
| 200% | 720 × 406 | 17 | Passed | None |

The browser reported DejaVu Sans Condensed in the sampled function buttons and issuer table cell. A single cold navigation to the local monitor at each zoom finished DOMContentLoaded in 137–377 ms. This is a small local fixture. It provides no production latency guarantee. Component-level scrolling of wide tables remains possible. Full assistive technology, visual contrast, browser diversity and multi-monitor behavior require review.

## Calculation checks

The deterministic JavaScript test validates examples, rejects invalid files and enforces the date cutoff. A separate calculation in Python cross-checked 12 outputs each for 30 cases. The lengths were 30, 31, 39, 40, 99, 100, 101, 252, 1,000 and 10,000, with annual hurdles of −2%, 0% and 7.5%. The series used seed 234, six-decimal simple percentage returns, paired observations and no missing dates. The reference used log accumulation for growth and drawdown, sample standard deviation, regression and correlation from Python statistics, and 100 equal slices per observation for fractional tail mass. All 360 comparisons met 1e−10 absolute or relative tolerance. The largest absolute difference was 4.31e−14. Use decimal fields in the CSV. Scientific notation is rejected.

## Candidate evidence by assignment

Of the 37 reserved IDs, 26 still have pending sprint verification on main. Some rows describe preserved functionality only. No acceptance status changes follow from this worksheet.

| Feature ID | What was checked or preserved | What remains to validate |
|---|---|---|
| YEL-CORE-014 | Issuer command with ticker, market and GP | International symbol ambiguity and asset types |
| YEL-CORE-016 | UK register search, profile, filings and charges, including denied access | International registries beyond the UK and live coverage |
| YEL-TERMINAL-049 | Watchlist route and layout, legacy persistence test | Cross-device watchlist conflicts with real users |
| YEL-MACRO-004 | GDP change over two reported periods | Release vintages and revisions |
| YEL-MACRO-005 | CPI level, units and unavailable PPI state | Complete CPI and PPI histories |
| YEL-MACRO-006 | Payroll zero, unemployment and employment filter | Additional labor series and vintage coverage |
| YEL-MACRO-008 | Reported rates by group and cutoff separation | Broader countries and tenors |
| YEL-MACRO-009 | Four shared-date Treasury yields, +14 and −20 bp cases | Additional curves, missing observations and provenance on live data |
| YEL-MACRO-012 | WDI merchandise import and export samples by country | Direct WTO availability and timeliness |
| YEL-RISK-001 | Frozen ledger, cash, rebuild and export | Complete multi-asset accounting |
| YEL-RISK-003 | One-session historical loss quantiles at 95% and 99% | Other horizons, adequacy of actual samples |
| YEL-RISK-004 | Fractional historical tail loss means | Independent review of tail assumptions and data |
| YEL-RISK-005 | Parallel shocks at fixed cash, cost fallback | Nonparallel and correlated shocks |
| YEL-RISK-007 | Annualized Sharpe with configurable hurdle, zero variance | Actual calendar and benchmark conventions |
| YEL-RISK-008 | Annualized Sortino and zero downside | Target-return policy and irregular sampling |
| YEL-RISK-009 | Running peak, maximum loss, chart cursor, resize and reset | Flow adjustment supplied by the importer |
| YEL-RISK-011 | SIC group allocation and cash | Geographic exposure and look-through |
| YEL-RISK-013 | Beta, correlation and tracking error for paired sessions | Calendar alignment, benchmark eligibility and licensing |
| YEL-RISK-018 | Five illustrative shocks plus user shock | Multi-variable scenarios and valuation changes |
| YEL-UI-001 | Desk coverage, watchlist and filing layout | Full live data and density review |
| YEL-UI-002 | Combined issuer and chart query | Complete mnemonic coverage |
| YEL-UI-003 | Ctrl K, Escape, slider and splitter keys | Full shortcut conflicts across platforms |
| YEL-UI-004 | Resizable company panel, saved width and Home reset | General docking |
| YEL-UI-005 | Issuer switching and SEC evidence | Linked state across independent windows |
| YEL-UI-006 | Existing workspace control retained | Full save, restore and conflict walkthrough |
| YEL-UI-007 | Actual 2560 and 3440 wide captures | Separate physical displays |
| YEL-UI-008 | Fiscal summary and numerical risk tables | Larger financial datasets and precision |
| YEL-UI-009 | Price, volume, resampling, average, window and drawdown | Rights-cleared live OHLCV, gaps and corporate actions |
| YEL-UI-017 | Command dialog and directory retained | Search discoverability and help completeness |
| YEL-UI-018 | Unenrolled, expired and authorized paths with mocked grants | Production authorization and account lifecycle |
| YEL-UI-020 | Focus, zoom, viewport and keyboard checks | Screen readers, contrasts and touch ergonomics |
| YEL-UI-021 | 136 route and width combinations, desktop flow regressions | End-to-end acceptance for all features |
| YEL-UI-023 | Original directory event handlers retained | Favorite and pin persistence |
| YEL-UI-024 | Existing routing and selection retained | Back, forward and entity history across workspaces |
| YEL-UI-027 | Published series without grants, private diagnostics only with grant | Production provider freshness and upstream failures |
| YEL-UI-028 | Public OpenFIGI handoff, separate identifiers when authorized | Additional mapping systems and ambiguous instruments |
| YEL-UI-031 | Price provider, timing, missing grant and fallback | Cross-provider reconciliation and price disagreement |
