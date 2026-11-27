# Terminal 2.0 — PR A preservation baseline
Base 5994c57151c1cb80abe0c4394a5068ab283f839b. Static inventory only; behavior requires fixture and deployed checks. Existing UI and calculations are unchanged. Feature IDs: YEL-UI-021, YEL-UI-002, YEL-UI-003, YEL-UI-005, YEL-UI-006, YEL-UI-018, YEL-UI-020, YEL-UI-014.

## Captured contract
13 routes, 11 tabs, 9 workspace panels, 248 distinct literal DOM IDs including 139 static interactive/form/link IDs. Contract: [JSON](legacy_parity_contract.json). Includes aliases, storage literals and API path literals. Dynamically constructed controls, storage suffixes, private sync behavior and provider endpoints require separate verification; do not call the inventory exhaustive. No browser tests executed in this editing environment.

| Legacy route | Existing workspace | Proposed destination |
|---|---|---|
| #brain | terminal | Brain |
| #calendar | calendar | Intelligence / Calendar |
| #data | data | System / Coverage |
| #desk | desk | Home |
| #guide | guide | Help |
| #investments | terminal | Portfolio / Decisions |
| #methodology | methodology | Quant / Methodology |
| #models | models | Deals / Modeling |
| #news | news | Intelligence / News |
| #storage | data | System / Private storage |
| #terminal | terminal | Equities / Research terminal |
| #universe | universe | Quant / Scan builder |
| #watchlist | universe | Portfolio / Watchlist |

| Terminal tab | Proposed destination |
|---|---|
| snapshot | Equities / Overview |
| filing | Equities / Filings |
| brain | Brain |
| investments | Portfolio / Decisions |
| check | Quant / Diagnostics |
| charts | Markets / Charts |
| compare | Equities / Comparables |
| ideas | Intelligence / Ideas |
| portfolio | Portfolio / Paper ledger |
| alerts | Portfolio / Price rules |
| settings | System / Workspace settings |

## Functional regression coverage (existing test source inspected; execution pending)
| Function | Existing fixture / gate | Remaining verification |
|---|---|---|
| Scan weights, criteria, saved scans, watchlists, exclusions, CSV | browser_dashboard.py, test_scan_js.cjs | Compare old/new shell and stored keys |
| Company financial models, drafts, DCF, sector scenarios, exports | browser_dashboard.py; test_valuation_export.py; test_sector_models.py; test_model_suite_js.cjs | Compare calculations and downloads, all dynamic controls |
| Company search, source filings, peers, check screen | browser_terminal.py; test_filing_view.py | Verify live SEC reader separately |
| Charts, uploaded CSV, indicators, SVG, templates | browser_terminal.py; test_terminal_math.cjs | Compare new panel state and exports |
| Macro, news, calendar, filters | browser_market_views.py; browser_dashboard.py; test_calendars.py | Live feed health and actual deployed freshness |
| Idea watch, no trade, paper ledger, price rules | browser_terminal.py | Preserve exact journals and no-trade semantics; no broker |
| Brain, market questions and investments | test_brain_index.py; test_brain_decision.cjs; test_ai_research.mjs; test_market_ai.mjs | Browser parity for imported index, all journal actions, private AI disabled by default in fixtures |
| Owner-scoped private sync | test_private_worker.mjs; test_private_sync.cjs | Real authenticated multi-device check only with approved test account; preserve revisions and isolation |
| Navigation, routes, aliases, keyboard and appearance | new test_legacy_parity.py and extended browser_terminal.py | Capture CI screenshots and compare after shell |
| Report assets and missing data | test_report_assets.py; existing Python suite | Verify full snapshot build and public deployment separately |

## CI and release gate
Interface workflow now runs full Python unittest discovery, existing JS and browser checks; captures synthetic terminal screenshot. New test static checks do not prove behavior; browser tests verify direct hashes, aliases, single visible workspace and panel, history, and retained ledger/ideas. Require green baseline, document any failing pre-existing test without masking it. Do not enable redesigned default until complete dynamic control and data preservation comparison, browser accessibility, legacy fallback, account isolation and deployment verification. No secrets or paid requests. PR B only after PR A review and baseline checks; optional shell, not destructive rewrite.
