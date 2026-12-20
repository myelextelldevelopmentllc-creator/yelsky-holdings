# Terminal expansion: implementation and remaining coverage

The supplied Koyfin inventory is a product requirements reference. This project adds its own interface and calculations; it does not import Koyfin code, account content, subscriptions or licensed datasets. Dates and example values in that inventory are not financial inputs.

## Delivered in this update

The follow-up cash-flow update imports 10-Q US-GAAP observations from the SEC bulk archive, calculates trailing CFO, capex and FCF only from a complete annual year plus matching current and prior interim periods, and displays that check in company briefs. Scan builder has an optional positive trailing FCF gate. Existing saved strategy scores and DCF defaults remain annual; the trailing check does not convert them into current-period rankings. The public AI navigation and research guide is `AI_USER_GUIDE.md`.

Idea watch now saves a timestamped, browser-local pre-event thesis, scenario, decision and revisit trigger with snapshot provenance. It supports a **No trade · revisit** research state and CSV export without recording a paper transaction. It is not an owner-synced alert or background notification service. The existing FMP connector requests an earnings calendar; its actual availability depends on the configured key and endpoint entitlement. FRED currently supplies observations rather than an event schedule.

The in-site **10-Q filing** tab displays selected standardized 10-Q XBRL facts grouped by three-month, year-to-date and point-in-time basis, including SEC-reported outstanding shares and diluted weighted-average shares where available. A same-site Worker route can display the complete original SEC HTML filing in a sandboxed frame; it only accepts accessions in the published filing index and needs a Worker `SEC_CONTACT` secret. The original SEC link remains as a fallback. Live Worker-to-SEC access is not yet verified; the XBRL extract is not the full filing.

Open **Research terminal** in the sidebar, or `#terminal`. Open **Search / Ctrl K** (Command K on Mac) to navigate workspaces and find published companies. The existing `/` shortcut continues to focus global search.

- Search current published common-share candidates by company, ticker, exchange or SIC. This is not a global/multi-asset security master.
- Company snapshot: dated quote, annual revenue/FCF/margin/assets/liabilities, market-cap basis, financial source accessions, accounting checks and ticker-tagged news. Open existing financial models and company detail notes from the same workflow.
- Check screen: inspect the selected company against **current Scan builder settings**, including original eligibility, score/custom weights, thresholds, missing data, watchlist scope and institutional indicators. The final verdict uses the existing scan engine. The diagnostic table shows all configured criteria; the scan exclusion summary counts only the first failed criterion.
- Peer matrix: manually select up to five companies, inspect dates and cap provenance, and export CSV. It is not an AI-generated peer group or forward-estimate comparison.
- Chart studio: reported annual SEC history; same-metric annual company overlay; all/1/3/5/10-year ranges; raw, rebased performance, exact-date YoY and drawdown transforms; visible-window mean/median/range/population standard deviation; keyboard-accessible observation inspection; observation table; CSV and SVG downloads. Annual peers retain actual fiscal dates. Overlays use raw USD and overlap the primary company's range; normalized peer-return comparisons are not inferred.
- CSV chart input: explicit `date,value` format, unique valid dates, finite values, 2 MB/10,000 observation bounds. No quoting, embedded commas or locale-specific numeric formatting. Choose custom observations or user-verified daily positive prices; data stays in memory and is not uploaded or included in templates.
- Daily-price indicators: SMA, EMA, Wilder RSI, 12/26 MACD line, rate of change, population-standard-deviation Bollinger upper/lower bands, and annualized sample volatility of log returns (252 daily sessions assumed). Periods count observations, not calendar days. No MACD signal/histogram, VWAP or stochastic is inferred without implementing the additional inputs/calculations. Daily price history is imported in this release, not automatically fetched for 4,855 tickers.
- Chart templates and named scan/watchlist column views, saved in the browser. Table views affect display, not scan eligibility or exported financial values.
- Workspace appearance Light/Dark/System; sidebar ordering within groups.
- USD paper ledger with cash deposits/withdrawals, manual buys/sells, fee-inclusive average cost, realized/unrealized P&L, dated snapshot marks, missing-price handling, cash and holding limits, and export. No actual orders, automatic splits/dividends/FX, time-weighted returns or backtesting. Transactions use their recorded timestamp; no fabricated historical fills.
- Snapshot price rules with above/below thresholds. Evaluated when the panel opens using dated daily closes. These are not background alerts or external notifications.

Storage: terminal settings, rules and ledger are **browser-local**, separate from the existing opt-in Access/D1 sync allowlist. They must not be described as cross-device account storage. Imported chart observations are memory-only. Storage failures are reported. Existing notes/watchlists/models retain their existing sync behavior. Export paper transactions regularly.

## Full inventory disposition

## Next research workflow: pre-event ideas and calendar

- Add a financial calendar in YELSKY with upcoming earnings, economic releases, SEC filing deadlines, ex-dividend dates and corporate actions when a licensed or official source supplies each event. Show event time and timezone, source, last retrieval, confirmed versus estimated dates, and watchlist relevance. The existing earnings calendar is a starting point; do not present it as complete coverage.
- Add a pre-event **Idea watch** for watchlist companies. Record an analyst thesis, event date, baseline expectations, bull/base/bear outcomes, valuation range, invalidation criteria and a review date **before** the event. Display source dates and uncertainty. Rank ideas by a transparent combination of valuation gap, financial quality, revisions, positioning and catalyst timing only when those inputs are actually available; never label the ranking as a reliable prediction of which stock will rise.
- After watchlist benchmarks are available, add owner-scoped research alerts for price/valuation thresholds, estimate revisions, earnings dates, new filings and changes to the thesis. A **No trade · revisit** state should save the reason and a specific trigger without creating a paper transaction. Server-side evaluation and delivery are required before promising background notifications.
- Preserve a timestamped, point-in-time idea journal so paper results can be checked against what was known before the event. Include misses and unchanged ideas to avoid selection bias.


| Inventory section | Existing/delivered capability | Remaining scope and prerequisites |
| --- | --- | --- |
| 1 Navigation/platform | Sidebar, keyboard command search, light/dark/system, responsive browser | Native iOS/Android widgets, PWA offline behavior, broader navigation preferences |
| 2 Market dashboards | FRED charts, dated benchmarks, coverage and catalysts | Sector/country/factor/FX/commodity/bond matrices need historical and cross-asset feeds; standardized sector taxonomy separate from SIC |
| 3 Search | Current company/security and loaded news/transcript search | Global multi-asset/dead-security master, indexed corpus-wide transcript search, exchange/currency metadata |
| 4 Security pages | Company snapshot, existing financial workspace, dated quote/news | OHLCV history, adjusted total returns, ETF metadata/holdings, next earnings, estimates subject to provider entitlement |
| 5 Snapshots | Annual financial/accounting sources and selected valuation inputs | Dividend schedules, ownership, fund exposure, historic surprises, historical peer ranks require their own dated feeds |
| 6 Graphing | Annual/custom charting, two-company raw overlay, transforms, eight indicator options, templates/export | Candles/OHLC/volume, total returns, broad automated history, drawings, regression/scatter, additional indicators and chart styling |
| 7 Dashboards | Existing desk and terminal tools; named table views | General drag/resize widget engine, dashboard save/share and linked widget groups |
| 8 Watchlists | Existing watchlist, ticker news scope, named column views | Named multiple lists, groups, import, history columns and verified cross-device terminal settings |
| 9 Screener | Existing explicit scans, saved criteria/weights/indicators, new company check | Arbitrary nested rule builder, >500 criteria, fund/SMA universes and historical rank inputs |
| 10 Financial analysis | Existing statements, DCF, comps, scenarios, sources | Fully normalized quarterly/LTM/adjusted figures, consensus revisions, robust corporate-action share reconciliation |
| 11 News/documents | Existing news cards, filing monitor and entitled private transcript lookup | Licensed corpus, press-release feed, full-text indexing, cited summaries |
| 12 Calendars | Existing provider-dependent earnings calendar | Economic release schedule, consensus/actual/previous surprises, timezone-aware calendar grid |
| 13 Movers | Dated closes only | Two or more correctly adjusted dates, volume/history and exact universe membership; never derive moves from a lone price |
| 14 Personal portfolio | New manual USD paper ledger | Broker import/sync, lots/taxes, cash flows, corporate actions, benchmarking, FX and exposure analysis |
| 15 Model portfolios | Existing financial scenario models are company valuations, not model portfolios | Historical allocation engine, sleeves, drift/rebalance, corporate actions and point-in-time benchmarks |
| 16 Client portfolios | None | Household/account permissions, broker agreements, reconciliation, audit and data isolation |
| 17 Reports/proposals | Existing formatted model exports plus snapshot print and chart/peer exports | Branded multipage composition, report templates, client proposals and bulk exports |
| 18 Alerts | New local snapshot price rules; existing pipeline monitor | Server scheduling, private saved-rule storage, deduplication and explicit email/push delivery setup |
| 19 Custom data/formulas | CSV chart data, chart/table templates | Durable custom series, schema/source metadata, sandboxed expression engine and account sync |
| 20 Compare Matrix AI | New deterministic peer matrix | LLM service/key/budget, licensed source corpus, retrieval, citations and factual evaluation; not currently generated answers |
| 21 Sharing/export | Chart/table/ledger downloads, existing research/model exports | Private share ACLs, revocable links and safe embeds |
| 22 Data breadth | SEC US issuer extracts, Massive Basic EOD, FRED, available news/FMP | Global history, funds, bonds, options, ownership, estimates and redistribution entitlements are separate coverage projects |
| 23 Accounts/security | Existing Cloudflare Access/D1 architecture and owner-isolation tests | Verify live configuration, recovery/audit procedures; no SOC 2 certification or native 2FA implementation is implied |

## Next implementation sequence

1. Verify the deployed snapshot and first research decision using the existing acceptance worksheet. Reconcile three issuers with their filings.
2. Add selected-company adjusted OHLCV history caching and corporate-action validation. Then build candle/volume charts, normalized multi-security returns, movers and benchmark risk metrics.
3. Persist named watchlists, paper trades, chart settings and alert rules to owner-scoped D1, with migration/conflict handling and explicit account sign-in. Implement server-evaluated rules before offering delivery channels.
4. Add economic release calendars and entitled estimates/ownership/dividend feeds. Probe each endpoint first; FMP HTTP 402 is an entitlement limit, not a key-format error.
5. Build the widget layout engine and richer report composer on verified series/portfolio calculations.
6. Build point-in-time portfolio backtesting and cited document comparison only after their data and evaluation requirements are met.

This map intentionally distinguishes working features from planned breadth. Passing local tests does not establish live data coverage or a validated investment conclusion.

## Issuer evidence and price rules

Terminal → Snapshot links a valid SEC issuer CIK to the current EDGAR directory. Dated business summaries are limited to Apple, Microsoft, Alphabet, Amazon, NVIDIA, Boeing and General Motors. Each summary cites its original annual filing, names the reporting period and becomes eligible only after the filing date. Microsoft's September 2026 segment recast appears separately after the October 28 filing. The amendment links use available matching events only. They do not establish complete amendment coverage or historical ticker membership.

Changing companies selects the corresponding security in Price rules. An existing rule can be paused, resumed or removed. A duplicate does not replace a paused rule. Malformed saved data, simultaneous changes and failed writes leave the stored list intact. Only an eligible dated snapshot close can match a rule. Desktop notifications still require explicit opt-in in the open tab.

Checks are in `tests/test_issuer_business_evidence.cjs`, `tests/test_price_notifications.cjs` and `tests/test_issuer_business_browser.py`. The browser suite uses a loopback report and exercises issuer changes, linked evidence, paused rules and failed saves.
