# Research workspace redesign

## Design direction

A financial research application should prioritize comparisons, source confidence and repeatable workflows. The interface now uses a restrained neutral palette, a consistent spacing scale, readable system typography, a dedicated navigation rail, and distinct paper-like surfaces. Light is the default; a stored dark appearance is available. There are no external font downloads, chart libraries or third-party scripts.

Comparable platforms identified for reference were TradingView, Stock Analysis, Koyfin, TIKR and Finviz. Requests to their public pages were blocked by the environment proxy (403), so their current interfaces were not directly inspected. This implementation uses familiar research-workspace patterns, not copied assets or a claim to have observed a current reference design. Operator-provided screenshots can support a subsequent direct visual comparison.

Reference links:
- https://www.tradingview.com/markets/stocks-usa/market-movers-large-cap/
- https://stockanalysis.com/stocks/aapl/financials/
- https://www.koyfin.com/
- https://www.tikr.com/
- https://finviz.com/screener.ashx

## Information architecture

- **Stock screener:** financial cutoff, truthful price availability, coverage counts, compact research-lens controls, filters, sticky table headings and company column, dated prices and paginated comparisons.
- **Watchlist:** browser-local saved security identifiers (CIK, exchange and ticker), with no sign-in or claim of cross-device synchronization. Entering the watchlist clears screener filters so saved companies are not accidentally hidden. Unavailable browser storage does not break research flows.
- **Financial models:** company search, model templates, historical statements, forecasts, time-period projections, valuation, sensitivities and sources. The overview plots actual available annual revenue or free cash flow. Missing periods are not invented; the chart requires at least two observations. Fiscal dates are included in point labels/tooltips. It is not a stock-price chart or forecast.
- **Methodology:** scoring explanation and editable browser scenario weights.
- **Data & coverage:** unique companies, selected annual-period coverage, dated-price coverage, eligibility breakdowns and collapsed snapshot provenance. An annual period is not described as a complete statement.

Company briefs use progressive disclosure: current screen details are expanded, other lenses and filing evidence can be opened on demand, and the complete model has one clear entry point. Keyboard focus stays in the brief while it is open and returns to the trigger when closed. Escape closes the brief.

## Interaction and accessibility

Global search applies to the screener; `/` focuses it. Filters have visible or accessible labels, a reset action, and explicit empty states. Density and appearance preferences are stored locally. Star controls identify their security and pressed state. Numeric values use tabular alignment; missing prices show a dash with an explanation. Mobile screener tables retain company, daily price and score; the company brief provides the full figures. Model tables retain horizontal scrolling for multiyear comparisons. Motion is restrained and reduced-motion preferences are respected.

Navigation uses URL fragments and browser history. Old `#valuation-studio` links map to the models view. Switching views leaves the current model DOM intact, preserving edits. Research refresh detection continues to preserve edited model/scoring inputs.

## Validation

Run the existing unit/calculation suites plus `python3 tests/browser_dashboard.py`. Install the optional UI test extra with `python3 -m pip install '.[modeling,ui]'` and a test browser with `python3 -m playwright install chromium`. The browser helper can use an installed `chromium` or `google-chrome`, otherwise it uses Playwright's browser. Add `--screenshots <directory>` to save previews. All preview companies and financial figures are synthetic and labelled as interface fixtures; they are not research results.

The dedicated interface workflow runs on pull requests and relevant pushes to main, not every hourly financial rebuild. It checks navigation, local watchlists and reload persistence, filter reset, global search, keyboard access, company briefs, historical/model tabs, charts, theme and density controls, and mobile page overflow.

### Desk-first research workflow

The desk briefing precedes a separate configure → run → inspect scan flow.
Results never populate simply because a visitor opens the dashboard. The scan
builder groups thresholds in a three-column desktop grid (one column on small
screens), keeps optional weights collapsed, and separates run metadata from the
result table. Source coverage is a dedicated data view. Link-only news has its
own workspace with keyword/ticker and watchlist filters. Browser-local notes
sit in company briefs alongside original filing evidence.

The clock explicitly uses New York time without claiming holiday-aware market
status. Benchmark cards display only actual dated EOD closes. SIC counts describe
financial coverage rather than pretending to be a sector performance heatmap.
TradingView-style workspace separation and watchlists are design references;
current external pages were not accessible from this environment.

### Macro charts and editorial newsroom

Macro cards show dated levels with adaptive axes, actual calendar spacing,
keyboard observation sliders, hover inspection and expandable data tables.
Global 3M/1Y/3Y/5Y periods and Rates/Economy/Credit group filters avoid mixing
incompatible units. CPI index and year-over-year inflation are separate modes.
Recorded missing observations break line segments. FRED is fetched with a
six-year lookback so five-year CPI growth has a prior-year comparison; unavailable
history is never invented. Monthly and quarterly observations remain at source
frequency. Current revised series are not historical-vintage backtest inputs.

The newsroom uses a full-width lead card followed by a responsive story grid,
nine stories initially and progressive loading. Topic chips, timeframe, watchlist
scope and Priority/Latest sorting organize the feed. Earnings and SEC filing
monitors are separate collapsed sections with counts. Priority uses watchlist
mentions, headline-based event categories and recency; it does not establish
materiality, sentiment or investment merit. Source attribution, publication time
and the priority-method explanation remain available.

Optional provider images and short summaries are retained from Massive/Finnhub.
Images use lazy loading, no-referrer requests and topic placeholders when absent
or failed. Credential-bearing and private-network media URLs are rejected.
No publisher scraping or invented event photography is used. Respect provider
and publisher image-display permissions; a returned URL alone is not a separate
image license. Interface preview screenshots use explicitly fictional data.
