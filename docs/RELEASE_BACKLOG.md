# Release backlog and acceptance criteria

This is the consolidated list from the walkthrough and feature requests. The feature inventory in `terminal-feature-map.md` is the wider reference. Items below are **requested work**, not claims that the site already provides them. Keep this file current as implementation lands.

## Delivered and checkable in this branch

- [x] Keep 10-Q facts from the official SEC companyfacts bulk archive alongside annual facts.
- [x] Compute trailing CFO, capex, and FCF only where a complete annual year and matching current/prior interim periods were filed before the decision cutoff. Show unavailable otherwise.
- [x] Show trailing cash flow and dates in the company brief; add an optional positive trailing FCF scan gate. Existing saved strategy scores and DCF defaults are still annual.
- [x] Publish a feature-accurate AI/user guide in the site artifact and link it from the footer.
- [x] Add a browser-local pre-event Idea watch with snapshot timestamp, thesis, scenarios, revisit trigger, no-trade state and CSV export.
- [x] Add an in-site 10-Q extract with distinct period bases, outstanding/diluted share labels and citations; add a same-site, sandboxed SEC document reader gated by the published filing index.

## Research decision integrity

- [ ] Make latest quarterly balance sheet, debt, cash, diluted share count, acquisitions, and current operating trends visible within YELSKY with citations to the exact 10-Q/10-K and accounting checks. Do not silently infer liabilities from partial tags or substitute outstanding shares for diluted shares.
- [ ] Rebuild Value/Deep Value rankings around point-in-time trailing cash generation and reviewed net debt, not annual FCF yield alone. Show estimated cap confidence, filing dates, financial staleness, and reason for exclusion. Keep company/industry-specific assumptions separate.
- [ ] Add a decision panel with a defensible bear/base/bull range, valuation gap, source confidence, catalyst/review date, and an explicit **No trade · revisit** result. A result is not “order ready” when current share/debt/FCF or quote evidence is missing.
- [ ] Add post-event outcome tracking and include misses and rejections in aggregate paper analysis. The initial browser-local pre-event journal is available.
- [ ] Add point-in-time backtesting with delisted members, adjusted historical prices, publication lags, splits/dividends, fees and benchmark. Until then, describe the paper ledger as a manual ledger only.

## Public access and private user data

- [ ] Verify the production URL on desktop and phone widths on a second device/network. A successful Actions artifact or code push does not prove a Worker deployment.
- [ ] Keep public research pages available to anyone. Replace the single-email private storage restriction with a reviewed multi-user Access policy and owner-isolated D1 records if visitor accounts are to be offered. Never expose another user's watchlist, notes, rules or paper transactions. Define approval/invitation and revocation before enabling sign-up.
- [ ] Sync named watchlists, notes, model drafts, chart settings, paper records and research alerts across devices with conflict handling, export and deletion. Current browser-local terminal data stays browser-local until migration is tested.

## Watchlists, alerts, and calendar

- [ ] Add named watchlist benchmarks, dated total-return comparisons, sparklines, and clear price/percent changes. Do not infer return from one close.
- [ ] After benchmarks, add owner-scoped price/valuation/event/revisit alerts with server scheduling, deduplication and clear notification settings. **No trade · revisit** is a research reminder, not a paper buy/sell. Existing snapshot price rules run only when opened.
- [ ] Expand the financial calendar to sourced earnings and economic events, confirmed versus estimated dates, timezone, watchlist scope, previous/consensus/actual when licensed, and filing/ex-dividend/corporate-action dates when sourced. No unsupported “predict the move” label.

## Product and usability

- [ ] Verify the same-site SEC document reader against the deployed Worker and real SEC responses. The reader needs a Worker `SEC_CONTACT` secret, may be blocked by SEC, and is currently limited to the latest 10-Q and the share-count source filing in each snapshot.
- [ ] Complete mobile phone-width review, keyboard/accessibility audit, readable type, sticky/right-aligned financial tables, and benchmark/news presentation checks on the deployed build.
- [ ] Reconcile source coverage counts and plain-English labels across Desk, Scan builder, Methodology and Data & coverage. Explain missing factors and peer cohort sizes.
- [ ] Expand charting only after sourced adjusted OHLCV/history; add accurately computed benchmark moves and risk metrics. Keep any user CSV visibly user-supplied.
- [ ] Evaluate licensed feeds for estimates, ownership, ETF/fund coverage, transcripts and broader markets before claiming Koyfin-like depth. No provider upgrade or licensing purchase is automatic.
- [ ] Add in-app help using `AI_USER_GUIDE.md` and keep it synchronized with shipped controls. An optional AI assistant must cite current app/data sources, disclose missing inputs, and avoid guaranteed return claims.

## Release gate

Run Python/JS checks and a full SEC bulk refresh; inspect coverage, effective price date, trailing sample issuers and asset size. Test desktop/mobile navigation, public anonymous access, private data isolation, export and a second device. Deploy only a validated site. Record remaining gaps and do not present a preliminary screen as a purchase recommendation.
