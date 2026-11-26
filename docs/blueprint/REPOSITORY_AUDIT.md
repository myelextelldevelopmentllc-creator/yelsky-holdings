# Repository reconciliation — 2026-11-26
Base commit b47f927fb622c38d5d29bbe03e4401d0f30ff155. Static review only; no runtime, live deployment or credentials verified.
| Area | Evidence | Disposition |
|---|---|---|
| SEC ingestion and snapshots | research/database.py, sec.py, bulk.py, listings.py | Retain; extend identities |
| Screening | research/screening.py, config/screens.json | Preserve weights, coverage, exclusions and peer cohorts |
| Valuation | research/model.py, sector_models.py, valuation.js | Preserve existing DCF and sector methods |
| Terminal | docs/terminal-feature-map.md, research/terminal.js | Extend; do not remove current navigation or export |
| Macro/prices/news | fred.py, massive.py, finnhub.py, fmp.py under research/ | Partial; verify actual entitlement and data dates |
| AI | research/brain.py, cloudflare/ai-research.mjs, docs/PROJECT_OVERVIEW.md | Retain private retrieval and rule-based evaluations; add tool contracts |
| Paper ledger | docs/terminal-feature-map.md | Manual USD ledger only; no broker integration |
| Accounts | cloudflare/migrations and docs/RELEASE_BACKLOG.md | Existing owner isolation architecture; no verified live multiuser setup |
| Global/graph/Atlas | no dedicated implementation identified in reviewed tree | Planned, not verified absent in all code |
| Tests | tests/ and .github/workflows/ | Existing suites, not executed |
Existing release requirements remain: quarterly financial checks, trailing value screens, no-trade decision panel, post-event reviews, unbiased backtesting, mobile deployment verification, owner-scoped sync, named benchmarks, scheduled alerts, calendar, filing reader, accessibility, data coverage reconciliation, adjusted OHLCV and source entitlements. Read RELEASE_BACKLOG.md and terminal-feature-map.md in full before implementation. 
Conflict decisions: preserve light/dark and current HTML UI pending tested redesign; retain SQLite and D1 until incremental migration approved; do not reinterpret current US universe as global or historical; no promise of free paid-provider endpoints. Registry partial statuses are conservative static signals only; other items remain planned/unverified rather than marked complete.
