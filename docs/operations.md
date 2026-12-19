# YELSKY HOLDINGS: path to an operational research site

## December 19 web release controls

The public GitHub refresh workflow is manual. This section supersedes earlier automatic deployment and hourly scheduling instructions. Running the local CLI without `--sec-listings-only` preserves the existing research workflow and may use configured providers. Do not publish its output as a contained build.

The public build uses `--sec-listings-only` and a clean report directory. It preserves local optional caches and excludes their data from the new snapshot. This leaves price-dependent estimates, paid news and provider-specific features unavailable. A limited artifact cannot certify completion of the full product.

Before dispatch, verify the Actions allowance, storage rights for the SEC and both exchange directory files, and an actual SEC contact. Review the artifact, coverage, issuer samples, missing data states and Worker privacy controls. For publication, also verify public display rights, the intended audience and release security, then check that the deployment uses the same build revision. Keep a known-good rollback version and verify refresh.json and the app after publication. A 403 cannot establish freshness.

### Source review

- [Nasdaq symbol directory](https://www.nasdaqtrader.com/Trader.aspx?id=symbollookup) distinguishes data categories. Verify the terms for both nasdaqlisted.txt and otherlisted.txt before relying on an exception.
- [Massive market data terms](https://massive.com/terms/market_data_terms.pdf) limit the personal license. Check contractual rights for prices, corporate actions, derived fields and news separately.
- [FMP plans](https://site.financialmodelingprep.com/pricing-plans?planType=commercial) and [Finnhub enterprise terms](https://api.finnhub.io/pricing-startups-and-enterprise) describe redistribution options. A working key does not establish those rights.
- [FRED storage restrictions](blueprint/FRED_PERSISTENCE_RIGHTS_GATE.md) still apply. Review direct publisher alternatives individually.


This release is a **local, reproducible research workbench**. The HTML output is a dated snapshot. It is not a live market terminal. A public, automatically refreshed site needs durable storage, scheduling, deployment credentials, and a reviewed policy for each data source.

## Run the expanded workbench in Codespaces

From the repository root:

```bash
python3 -m pip install -e '.[modeling]'
python3 -m unittest discover -s tests -v
export SEC_CONTACT='Michael Yelizarov michael.yelizarov@icloud.com'
python3 -m research.cli sync-tickers
python3 -m research.cli build-universe
python3 -m research.cli ingest-candidates --limit 100 --offset 0
AS_OF=$(date -u +%F)
python3 -m research.cli run-screens --as-of "$AS_OF"
python3 -m research.cli research-report --as-of "$AS_OF" --out data/exports/research.html
python3 -m research.cli build-model AAPL --as-of "$AS_OF" --out data/exports/models/AAPL.xlsx
python3 -m research.cli status
```

Review each ingestion command's `failures` array. Continue in bounded pages with `--offset 100`, `--offset 200`, and so on. Save the snapshot ID: a new universe can change CIK order and offset boundaries. SEC request pacing is already enforced by the client. For the full current universe, download SEC's nightly bulk archives instead of making thousands of individual requests:

```bash
mkdir -p data/raw/sec
curl --fail --location --retry 3 --user-agent "$SEC_CONTACT" \
  --output data/raw/sec/submissions.zip \
  https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip
curl --fail --location --retry 3 --user-agent "$SEC_CONTACT" \
  --output data/raw/sec/companyfacts.zip \
  https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip
python3 -m research.cli bulk-ingest \
  --submissions-zip data/raw/sec/submissions.zip \
  --facts-zip data/raw/sec/companyfacts.zip
```

The bulk importer streams one company JSON at a time from each local ZIP, selects SEC annual tags required by the engine for the past seven calendar years, retains SHA-256 archive fingerprints, and reports absent XBRL/failed CIKs. Use `--limit 25` to pilot first. These archives can be large; check Codespaces disk space before downloading. The importer is idempotent, but review errors and fact coverage before publishing. The SEC bulk snapshot is nightly; incremental API refreshes can add more recent filings between bulk builds.

Edit `config/screens.json` to change strategy weights. Weights for each strategy must sum to 1. Quality, growth, value, GARP, deep value, turnaround, and quantitative composite screens use annual factors. The event-driven lens is a limited filing monitor: it ranks 90-day recency of selected SEC forms (8-K, SC 13D, S-4, DEFM14A, 13E-3, 425); it does not parse filing items, infer catalyst direction, or estimate success probabilities. Inspect the source filing before drawing conclusions. A run stores its snapshot, cutoff, config, factor values, coverage, peer cohort, scores, ranks, and exclusions in SQLite; its CSV is under `data/exports/`. A missing factor is omitted. The observed weights are normalized to 1 only when the configured minimum weight coverage is met; the CSV and dashboard show the factor percentiles. These are **research priorities**, not predictions.

For an operating-company scenario, copy a JSON file such as:

```json
{"revenue_growth":0.07,"operating_margin":0.18,"tax_rate":0.24,"fcff_to_nopat":0.75,"discount_rate":0.11,"terminal_growth":0.02,"net_debt":1500000000,"shares":100000000,"years":5}
```

Run `python3 -m research.cli build-model AAPL --assumptions assumptions.json --out data/exports/models/AAPL.xlsx`. Operating-company workbooks contain SEC source values and accessions, editable assumptions, forecast formulas, a scenario DCF, and an alternative EV/EBITDA exit-multiple scenario. The multiple is analyst supplied, not a sourced peer-comparable. Missing depreciation/amortization makes EBITDA unavailable unless an analyst supplies a margin. Banks and insurers use a simplified residual-income scenario; REITs use a net-income-plus-D&A FFO proxy; pre-revenue biotech gets a cash-runway and manual pipeline-rNPV scenario; utilities get a dividend-discount scenario with analyst-supplied dividends. Each specialist model documents omitted regulatory, property, reserve, pipeline, or rate-base data. These are research templates, not institutional-grade valuations. Without verified shares, per-share value remains blank. Cyclical mid-cycle and distressed recovery models, including their required normalized earnings, debt-priority, and recovery inputs, remain future work.

For a **price coverage pilot**, obtain a CSV you are permitted to use with `Date,Close` (and optional `Ticker,Adjusted_Close`). Then run:

```bash
python3 -m research.cli import-prices stooq_export.csv --ticker AAPL --source 'Stooq user export' --adjustment-policy unknown
python3 -m research.cli price-status
```

Mark `split_adjusted` or `total_return_adjusted` only after checking the provider's actual adjustment method. A closing price alone does not establish market capitalization. For the value strategy, supply a separate verified `ticker,as_of,market_cap_usd` CSV with `run-screens --market-caps path.csv`, then regenerate `research-report` with the **same** CSV and cutoff. This avoids displaying an unverified price-derived valuation.

### One-command local rebuild and preview

After downloading the two official SEC ZIPs above, run:

```bash
python3 -m research.refresh \
  --submissions-zip data/raw/sec/submissions.zip \
  --facts-zip data/raw/sec/companyfacts.zip
python3 -m http.server 8000 --directory data/site
```

Open the forwarded Codespaces port or `http://localhost:8000/`. The refresh command downloads a fresh SEC ticker map and both exchange directories, imports the current common-share universe from the local SEC ZIPs, runs every configured screen, and builds `data/site/index.html`, `index.csv` and `refresh.json`. It requires at least 1,000 common-share candidates, at least 50% selected annual-fact coverage, directories no older than seven days and saved runs for the core quality, growth, and value lenses. It retains the previous site if a check fails. These thresholds are first-pass safeguards, not proof that every company's figures are complete. Check `refresh.json` and the source filings before publishing.

For a tiny offline fixture or exploratory run, the CLI accepts `--offline --nasdaq-file ... --other-file ... --min-candidates 1`; this does not meet the public build threshold. You can also preview the validated site with `npx wrangler dev`.

### Automatic Cloudflare deployment

The repository includes `.github/workflows/refresh-site.yml`. A relevant merge to `main` now starts a validated refresh and deploy; scheduled refreshes remain controlled by `ENABLE_PUBLIC_REFRESH`, and manual dispatch deploys only when `deploy` is selected. Ensure the SEC and Cloudflare secrets are configured, then inspect the workflow result and the deployed `refresh.json` manifest.  It runs a fresh build on a GitHub-hosted runner, uploads a reviewable site artifact, and deploys **only after the build succeeds**. The previous Cloudflare version stays online if a refresh fails. GitHub-hosted runners are temporary, so this first version rebuilds from the SEC bulk files each run; it does not rely on an Actions cache as its database. NasdaqTrader directory snapshots have a separate Actions cache and may be reused for up to seven days after a provider failure; that cache is populated only after a successful refresh.

1. In your GitHub repository, open **Settings → Secrets and variables → Actions**. Add repository secrets `SEC_CONTACT` (your SEC name and email), `CLOUDFLARE_API_TOKEN` (a token restricted to Workers editing in your Cloudflare account) and `CLOUDFLARE_ACCOUNT_ID`. Keep these out of Git and the website.
2. Push the full tested update once. In **Actions → Refresh YELSKY HOLDINGS research**, start `Run workflow` with **deploy = false**. Inspect the run time, failure counts, `refresh.json`, and uploaded site artifact. Standard GitHub Linux runners have finite disk and time; a full SEC ZIP rebuild needs a real first run to confirm it fits.
3. Review the public display rights for the exchange directory and any later market-price source. When ready to publish, add repository **variable** `ENABLE_PUBLIC_REFRESH` with value `true`. Run the workflow again with **deploy = true**. It will deploy the validated `data/site` static assets to the Worker named in `wrangler.jsonc`.
4. The scheduled job then runs at **12:23 UTC Monday–Friday**. Check the site's `refresh.json` for the last successful date and monitor failed or missed Actions runs. A schedule is best effort; a failed job does not replace the last site. Disable automatic publishing by changing `ENABLE_PUBLIC_REFRESH` to `false`.

The public site updates after each successful scheduled run. It is an **end-of-day fundamental research snapshot**, not live stock quotes. SEC's individual APIs may publish filing data earlier than the nightly bulk files, but this workflow intentionally uses the bulk snapshot for broad coverage. The value lens stays unscored without a verified, permitted market-cap feed. Costs and GitHub Actions usage depend on how long the full rebuild takes in your repository; check the first run before leaving it on a schedule.

### Manual Cloudflare snapshot deployment

After reviewing Nasdaq Trader and any contributed market-data display rights, create a minimal site build in the ignored `data/` directory:

```bash
AS_OF=$(date -u +%F)
python3 -m research.cli run-screens --as-of "$AS_OF"
python3 -m research.cli research-report --as-of "$AS_OF" --out data/site/index.html
npx wrangler deploy
```

`wrangler.jsonc` is already configured for Cloudflare Workers static assets. Wrangler asks you to authenticate to your own Cloudflare account on manual deployment; the site can then use a `workers.dev` subdomain. This publishes a **dated HTML/CSV snapshot**, not a live API or continuously updated model. Do not publish a `--market-caps` CSV or third-party price series until their display rights have been checked. The automated workflow has not been run against your GitHub or Cloudflare account.

## Data tables

| Table | Current role |
| --- | --- |
| `issuers` | SEC CIK, name, SIC and entity type |
| `securities` | Current ticker, exchange, provisional type, classification and source snapshot |
| `filings` | CIK, accession, form, filing and report dates, source hash |
| `financial_facts` | As-filed XBRL observations and period, accession, source hash |
| `prices` | Explicit-source historical closes, optional adjusted closes, adjustment policy |
| `factor_values` | Computed raw factor values for each saved run and security |
| `screen_runs` | Cutoff, snapshot, strategy config, coverage counts, run time |
| `screen_results` | Scores, ranks, peer cohorts, factor percentiles and exclusion reasons |

Immutable `listing_snapshots`, `listing_observations`, `security_observations`, and `sources` add audit history. `securities` is a **current** convenience table; symbol changes and delistings need a historical security master before backtesting.

## Available factors and limitations

The engine calculates 22 candidate factors when the needed inputs exist: estimated ROIC, FCF consistency, operating margin stability, liabilities/assets, cash conversion, operating margin, gross margin, net margin, return on assets, one-year revenue growth, three- and five-year revenue CAGR, operating cash growth, one-year FCF growth, FCF margin, capex intensity, asset turnover, cash/assets, earnings yield, FCF yield, EBITDA yield, and filing recency. Revenue history, standard SEC tags, a dated market cap, and selected recent SEC forms constrain coverage. Estimated ROIC uses available debt, equity, cash and a tax-rate approximation; it should be reconciled against the filing. A five-year CAGR is absent until six comparable annual periods are available. Price observations are stored for coverage evaluation; they are not presumed adjusted or fed into scores.

Bank/broker and insurance models use simplified residual-income scenarios; REITs use a clearly labeled FFO proxy; pre-revenue biotech uses cash runway plus manual pipeline rNPV; and utilities use an analyst-input dividend discount. These are not substitutes for regulatory capital, property, reserve, pipeline, or rate-base analysis. Cyclical mid-cycle and distressed recovery methods are not yet implemented. Growth, quality and value scores are not combined into a buy signal. The event-driven lens ranks selected SEC filing recency only; it does not assess catalyst direction or probability.

## Production milestones

1. **Complete and validate coverage.** Run the included SEC ZIP importer across the universe, reconcile annual tags and units against representative filings, track CIK and listing mapping exceptions, and backfill the current candidate universe. Add freshness and completeness gates; failed or partial builds must not replace the published snapshot.
2. **Make the data durable.** The scheduled static-site build now reconstructs a fresh SQLite database and promotes only a validated report. For incremental updates, personal model history, and full point-in-time research, move SQLite snapshots and optional Parquet partitions into versioned object storage (such as R2), with checksums, backup copies and retention. GitHub Actions runners are temporary; their local `data/` cannot be the sole long-term research database. Keep raw evidence private as appropriate.
3. **Evaluate a permitted price feed.** Pilot Stooq CSV coverage and validate splits, dividends, ticker mapping, gaps, delisted names, usage and redistribution terms. If inadequate, evaluate a licensed or allowed alternative. Add verified shares and market caps with explicit as-of dates before value rankings become broad coverage. Never assume a free web page grants a public data license.
4. **Monitor and improve automation.** The included GitHub Actions workflow builds and deploys a validated static snapshot when enabled. Record its run time and resource usage, alert on missed/failed runs, add incremental processing and persistence if full rebuilds exceed the available Actions budget. `refresh.json` records the last successful snapshot and coverage; it is not an automatic alerting service.
5. **Deploy the frontend.** Use the included static Workers configuration for a reviewed snapshot first. Then build the Next.js + TypeScript frontend for search, saved filters and model request forms. Keep SEC fetching and Python/Excel model generation in scheduled or authenticated backend jobs; do not expose data keys in client code. A public model request needs authentication or throttling, an asynchronous Python worker and temporary workbook downloads.
6. **Research and backtesting.** Add financial reconciliation, unit tests on representative industries, analyst review of generated models, disclosure of assumptions, and historical security membership/corporate actions before making performance claims. Publish methodology and source attribution with each dated report. Backtest only on point-in-time data with delisted securities and known publication lags.

Professional feeds (Bloomberg, FactSet, S&P Capital IQ, LSEG, Daloopa and FMP) can be adapters **only when account access, API entitlements and display/redistribution rights are confirmed**. A paid terminal login or free plan does not imply an API or permission to put its data on a public site. Store provider credentials as server-side secrets. Present any licensed data with its vendor-required attribution and permitted freshness.


## Interactive browser workbench

Regenerate the report after updating the code. The dashboard now shows a Customize weights panel. Changes reweight existing saved percentiles within the active strategy, retain the original eligibility exclusions, and enforce the saved factor coverage threshold. They are temporary browser scenarios; reset restores the saved results. Saved run metadata and the main CSV remain the original results.

Search for a company and select its ticker to open editable operating-company DCF and EV/EBITDA exit-multiple scenarios, or a category-specific first-pass model for banks/brokers, insurers, REITs, pre-revenue biotech, and utilities. The DCF and exit multiple use SEC annual facts where available; the exit multiple is user-supplied, not sourced from market comparables. Sector models expose their assumptions and limitations. Download model CSV exports assumptions and scenario outputs; they are not formula-based workbooks. Use `build-model` for an editable XLSX. Stale or missing financials remain unavailable, and no live quotes or licensed vendor integrations are implied.

Run `python3 -m unittest discover -s tests -v` and `node tests/test_workbench_js.cjs` to validate. Refresh the generated HTML with `python3 -m research.cli research-report --out data/exports/research.html`. Cloudflare serves the separate validated `data/site` output; use the configured refresh workflow to rebuild and deploy it. Code pushes alone do not publish generated files.

## Financial model workspace

The dashboard sidebar now links to **Financial models**. Search by company name or ticker, open a company, and switch between Overview, Historical statements, Assumptions & forecast, Valuation & sensitivity, and Sources. The new workspace uses statement-style rows, fiscal-period columns, USD millions, percentage inputs, totals and missing-value markers. Open company details and choose **Open full financial model** for a direct shortcut.

The history contains up to five available comparable annual periods of selected standardized SEC facts. It is not a complete reproduction of audited financial statements. Added extraction fields include cost of revenue, R&D, SG&A, interest expense, current assets and liabilities, net PP&E, retained earnings, and investing/financing cash flow. Reimport existing SEC archives to populate these fields; the scheduled refresh imports them automatically after this change is deployed. Unavailable tags remain blank. The balance check compares the reported assets, liabilities and stockholders’ equity and can differ because of noncontrolling interests or issuer-specific presentation; investigate rather than force a balance.

Historical details are written as `<report-stem>-financials/<CIK>.json` and loaded when a company is opened. Deploy the whole generated site directory, including these files. This avoids embedding every company's multiyear statements in one oversized Cloudflare asset. The JSON cutoff must match the dashboard cutoff. Downloading only the HTML retains embedded latest-year data but does not include multiyear detail; the workspace displays a warning when it cannot load it.

Operating DCFs offer two explicit cash-flow methods: the original FCFF proxy, and an analyst-input bridge `EBIT × (1 − tax rate) + D&A − capex − ΔNWC`. In bridge mode, D&A and capex use revenue ratios; working capital uses incremental revenue times an analyst-entered working-capital ratio. Missing assumptions block the calculation. Tax losses currently imply scenario tax benefits; no tax-loss carryforward schedule is modeled. Missing debt/share inputs withhold equity/per-share values until verified values are entered. A zero net-debt assumption must be explicit.

The valuation bridge separates forecast PV, terminal value and its PV, enterprise value, net debt, equity value and per-share value. A 5×5 WACC/terminal-growth table shows enterprise-value sensitivity. Exit-year EV/EBITDA values are labelled as future values and their discounted present values are displayed separately. These are not an integrated three-statement model, LBO, or live trading valuation.

**Download formatted Excel** writes a genuine `.xlsx` with up to nine worksheets, typed numeric cells, number formats, frozen headings and source references. It is a formatted snapshot of the current scenario, not a formula-driven forecast workbook; change inputs in the dashboard to recalculate, or use the existing `build-model` CLI for its formula workbook. **Print current view / PDF** prints the currently selected tab. Sector models remain accessible through company details; their historical statements are available in the new workspace.

Presentation references for further review: [NYU Stern / Aswath Damodaran valuation spreadsheets](https://pages.stern.nyu.edu/~adamodar/spreads.html) and [Microsoft annual report](https://www.microsoft.com/investor/reports/ar25/index.html). Network access to these publications was blocked during implementation; no data or proprietary template was imported from them. The layout uses conventional financial-statement and valuation presentation.

Validation: `python3 -m unittest discover -s tests -v`, `node tests/test_workbench_js.cjs`, and `node tests/test_valuation_js.cjs`. The Python suite opens the browser-generated Excel bytes with openpyxl and checks number formats, source links and missing-value cells.

### Cloudflare asset-size protection

Public refresh builds keep the HTML as an application shell and write screening data into `<report-stem>-data/chunk-*.json` assets, each bounded to 1 MiB. The dashboard loads these with four concurrent requests and verifies their build identifier and row counts before rendering. A failed request displays an error instead of silently showing an incomplete universe. Deploy the complete `data/site` directory, including both `index-data` and `index-financials`.

The refresh validates every generated asset against Cloudflare's 25 MiB per-file limit before promoting the snapshot. A failure leaves the last successful local site in place. Local `research-report` exports keep their existing embedded screening data by default.

### Time-period financial projections

The model workspace has a **Time-period projections** tab covering next week, next month, next 3 months, next 6 months, next 12 months, and next 3, 5 and 10 years. It shows a period-end date, end-of-period annual revenue run-rate, revenue accumulated over the period, operating income, and the selected FCFF/proxy scenario. Highlight any period; the annual periods can also set the DCF forecast horizon. The formatted Excel export includes a ninth worksheet with the eight scenarios.

These are financial scenarios starting at the dashboard decision cutoff and using the latest available annual revenue as the starting run-rate. They are not stock-price forecasts, quarterly estimates from management, or live market data. Constant margins and smooth annual growth omit seasonality and business shocks. Monthly/yearly horizons use calendar months divided by 12; next week uses 7/365.25 years. Dates clamp to the last day when a target month lacks the starting day. Accumulated revenue integrates the smooth annual run-rate, so it is distinct from the terminal annual run-rate. In explicit FCFF mode, the projection subtracts the change in working capital implied by the change in annual revenue run-rate. Historical fiscal-period lags remain visible.

### Hourly refresh and model templates

The scheduled workflow now runs at minute 23 of every hour (UTC), including weekends. GitHub scheduled jobs are best-effort and can be delayed; this is not an exact-time service guarantee. Each run regenerates the research snapshot, while the underlying SEC bulk financials retain the cadence of the official archives. Hourly rebuilds do not make annual statements or prices live.

The workflow checks official SEC archive ETag/Last-Modified metadata and reuses an integrity-validated archive cache while both source versions remain unchanged. If HEAD metadata is unavailable it uses a key that changes hourly, so stale archives are not reused indefinitely. New downloads are CRC-checked before import. Full screening still consumes Actions runner minutes; review usage after enabling the hourly schedule.

Open dashboards check the published manifest every minute. A new snapshot reloads automatically unless numeric model inputs have been edited. In that case, a banner offers an explicit reload, leaving the edited model open. This does not persist edits across browser sessions.

The Financial models workspace now has a **Model templates** tab. It offers historical statements, proxy DCF, explicit FCFF DCF, exit-multiple valuation, and the existing sector-specific models when the company has compatible facts. An integrated three-statement model and LBO are marked as planned, not presented as completed products. Price feeds remain disconnected until a provider account, endpoint entitlements and public-display permissions are verified.

### Organized research interface

The dashboard now separates screener, local watchlist, financial models, methodology, and data coverage into navigable views. Appearance and row-density controls persist in the browser. `/` focuses global search; stars save securities locally. Company briefs group screen details and filing evidence into expandable sections. Financial model overviews plot reported annual revenue/free cash flow rather than invented market-price history. The full source provenance and missing-data reasons are on **Data & coverage**.

The redesign preserves the existing quote connector, projections, model calculations, exports, hourly workflow and chunked asset-size protection. UI browser checks run in a separate workflow on code changes rather than adding browser setup to every hourly data rebuild. See [design and validation notes](interface-design.md).

## Research desk, configurable scans, and news

The default view is a desk briefing, not a table of the entire universe. It shows
coverage of the published dataset, available SPY/QQQ/DIA/IWM end-of-day closes,
local watchlist entries, SIC coverage counts, and SEC filing events. These are
source observations, not intraday indicators or inferred market returns.

Open **Scan builder**, select a strategy and thresholds, then **Run scan**. The
browser evaluates the already published snapshot; it does not ingest new SEC
filings. Results retain original screen eligibility and use saved peer
percentiles when custom weights are selected. The default limit is 50 matches,
with a maximum of 250 and 25 rows per page. Required missing metrics exclude a
candidate. Changing criteria clears the prior result until the next run. Presets
and research notes are stored only in that browser, without server sync.

Scan CSV exports contain the retained matches, score/rank, cutoff, snapshot ID,
run timestamp, annual financial figures, and dated closes. The complete original
research CSV remains available under **Data & coverage**. Neither export changes
saved database screen runs. Model and workbook downloads remain available.

### Optional Massive news

The hourly workflow runs `python3 -m research.news` using the existing
`MASSIVE_API_KEY` repository secret. It requests at most 100 recent items from
`GET /v2/reference/news`, saving only headlines, publisher names, publication
timestamps, ticker tags, and HTTPS original-article links. Full articles are not
copied. There is a 13-second pause after the EOD step to respect the Basic call
budget even when the previous step needed holiday fallback calls.

Basic-plan access to this endpoint is **not verified** by these code changes.
The current provider documentation/plan pages could not be accessed from the
implementation environment. A real workflow request must confirm entitlement.
The connector publishes `access_denied`, `rate_limited`, `unavailable`, or
`unconfigured` instead of inventing headlines or stopping the financial build.
A news cache older than three hours is withheld. Publication timestamps remain
visible; an hourly fetch is not a live news stream. The endpoint returns a
limited recent feed, not exhaustive coverage of every listed company.

For a real validation run after merging, run **Refresh YELSKY HOLDINGS research**
on `main` with **deploy unchecked**, inspect `Fetch optional stock-news headlines`
and `Rebuild and validate site`, then inspect `refresh.json` in the saved site
artifact (`news_status` records the outcome). After review, run with deploy
checked. Scheduled deployment continues to require `ENABLE_PUBLIC_REFRESH=true`.
The existing price connector still fails on denied price entitlement; optional
news failure alone does not suppress a valid financial snapshot.

For faster licensed news later, evaluate Massive's news offerings/partner feeds,
Benzinga's financial news API, or Finnhub's company news API. Verify current plan
entitlement, latency, ticker coverage, and public display rights directly with
the provider. These alternatives are recommendations, not installed connectors.

### Next desk capabilities

Prioritize an earnings/corporate-action calendar, screen-change alerts,
portfolio position and sector exposure, comparable-company analysis, and linked
three-statement/DCF/LBO models with balance checks. Intraday technical studies
require suitably licensed dated price history; these are not derived from a
single daily close. Shared presets, notes and an audit trail require authenticated
server storage before they can work across devices.

### Finnhub news alongside Massive

Save your **Finnhub API key** as the GitHub Actions repository secret
`FINNHUB_API_KEY`. A webhook secret is not an API key; this connector does not
use webhooks. Never put either credential in dashboard JavaScript or a commit.

The existing hourly `python3 -m research.news` step now requests Finnhub's
`GET https://finnhub.io/api/v1/news?category=general` with the `X-Finnhub-Token`
header, in addition to Massive when its key is configured. Finnhub requires one
request per build. It supplies general-market headlines, not financial statements
or a complete per-company news universe. Ticker/watchlist filtering uses only
provider-supplied related symbols. This update does not replace end-of-day prices
with Finnhub quotes or change the SEC financial data source.

The combined `data/raw/market/news.json` snapshot holds up to 100 recent unique
article links, sorted by publication time. Duplicate URLs favor Massive's title
and attribution and combine available ticker tags. Each item shows its provider;
provider-level success/denial/rate-limit status is shown even when the other feed
works. Either provider can operate independently. Optional news outages do not
block the SEC build. Cache freshness and headline timestamps remain enforced.
Older reports with only `massive-news.json` continue to work.

After merging, run the refresh workflow with **deploy unchecked**, inspect the
`Fetch optional stock-news headlines` output for `Finnhub market news: available`,
and inspect `News & events` in the saved artifact before deployment. Actual key
access has not been tested in this workspace because no Finnhub API key was
available. Provider plan entitlement and applicable public-display rights still
apply; this is an hourly snapshot, not streaming news.

## Institutional selection funnel and model suite

The scan builder includes optional thresholds for 3-/5-year revenue CAGR,
positive-revenue-growth consistency, estimated ROIC, annual FCF and positive-FCF
consistency, operating margin and margin improvement, long-term-debt/EBITDA,
trailing P/E, EV/EBITDA and EV/sales proxies. Data availability counts accompany
every field. Ratios require recent annual facts (540 days); market-cap multiples
also require an explicitly supplied market cap dated within 30 days. A daily
stock close alone cannot establish company market capitalization. Missing debt
components, D&A, cash, positive earnings or denominators withhold the affected
ratios. Inspect each company's indicator notes for definitions and omissions.

Analyst earnings revisions, insider ownership, momentum and volatility are
listed but disabled without their source datasets. Finnhub general news does not
supply estimate histories, beneficial ownership or adjusted price histories.
Competitive advantage is a documented qualitative assessment, not a ratio score.

After a scan, the funnel shows actual listed-security counts: published universe;
basic filters plus strategy coverage; financial thresholds passed; top-N research
shortlist; analyst-reviewed research; and analyst-designated investment
candidates. These are not targets forced to 5,000/1,000/200/50/10. Multiple share
classes can represent one company. The research shortlist is capped by the
user's result limit. Company briefs let analysts save a thesis, evidence
references, completed-research checkbox and competitive-advantage assessment.
Investment candidacy requires completed research and supported competitive
advantage. These browser-local records are not independently verified approvals
or investment recommendations. CSV exports include criteria, indicator values,
analyst stage, cutoff and snapshot identifiers.

The financial model workspace now includes five model families:

- DCF: existing proxy and explicit FCFF bridge, editable assumptions and sensitivities.
- Linked three-statement forecast: annual operating-company income statement,
  balance sheet and cash flow; D&A, PP&E, working-capital, equity, debt repayment,
  cash and revolver schedules. Opening balances must be complete and balance.
  Opening data mapped from SEC aggregates must be verified by the analyst.
- Comps: same-two-digit-SIC operating peers, deduplicated by issuer, with trailing
  P/E, EV/EBITDA and EV/sales proxies and usable-peer counts/medians. Validate
  comparability; the group is a research starting point, not a peer recommendation.
- Bull/base/bear scenarios: growth/margin shifts of ±2 points and WACC ∓1 point
  around editable DCF assumptions, plus the WACC/terminal-growth sensitivity grid.
- Factor/quantitative rankings: saved quality, growth, value, profitability and
  other configured peer ranks, with custom weights in the scan builder. Missing
  price-history and alternative-data signals are explicitly unavailable.

The three-statement engine is simplified: other assets/liabilities are constant,
interest uses beginning debt (avoiding circularity), taxes are zero on losses,
D&A cannot exceed beginning PP&E, dividend payout uses positive earnings, and
cash shortfalls assume revolver funding. Credit availability and covenants must
be verified. Negative equity and required borrowing generate warnings. Complete
and calculate the inputs before Excel export; changing inputs invalidates the
export until recalculation. Exports are formatted numeric snapshots, not Excel
formula models, and include assumptions and provenance. Specialized businesses
retain their sector models rather than using this operating-company forecast.
LBO remains a separately planned model and is not enabled by this change.

## Next-phase setup: APIs, private storage and monitoring

### 1. Add API secrets

Create GitHub Actions **repository secrets** `FRED_API_KEY` and `FMP_API_KEY`.
FRED keys: https://fred.stlouisfed.org/docs/api/api_key.html . FMP keys and plan
entitlements: https://financialmodelingprep.com/ . Do not commit keys or paste
them in chat. Existing SEC_CONTACT, Massive and Finnhub settings still apply.
No key has been supplied or entitlement verified in the implementation workspace.

The workflow fetches eight FRED series, preserving observation dates and units;
CPI year-over-year change uses the same calendar month one year earlier. Daily,
monthly and quarterly series have separate age warnings. Current observations
can be revised and are not point-in-time macro vintages. No Treasury yield is
automatically substituted for WACC.

After universe/SEC import, FMP's stable market-capitalization-batch endpoint
requests dated market caps in batches of 50. It supplies caps only, not diluted
shares, full fundamentals, ownership, estimates, transcripts or options. Confirm
this endpoint and your intended public display are permitted by your plan. The
market-cap endpoint is opt-in: set GitHub Actions repository variable
`FMP_MARKET_CAPS_ENABLED=true` only after confirming entitlement and display
rights. It defaults to false so an unentitled plan does not repeatedly receive
HTTP 402; SEC-based share-count estimates remain available and labeled as
estimates. `FMP_MAX_REQUESTS` is a repository
variable, default 100 (maximum 200); select it to fit the account's limits.
FMP requests are paced, with a strict per-run request budget and no hidden retries; FRED transient failures use bounded backoff. Usable caps
are cached daily and wired into both saved screens and report valuation inputs.
Denied/partial access is recorded in refresh.json; missing values remain missing.
Ambiguous tickers are excluded. No market cap is inferred from a stock close.

Run `python3 -m research.readiness` locally to see credential presence and cached
provider status without printing key values. Local environment variables are
separate from GitHub repository secrets. After merge, run the Actions refresh
with deploy unchecked and inspect the macro panel, market_caps status/coverage
in refresh.json and news statuses before deployment.

### 2. Configure PRIVATE account storage

The public dashboard remains public. The `/api/*` namespace requires a verified
Cloudflare Access JWT and a configured single-account email; no configured
identity/database means 401/503, never anonymous storage. Static assets contain
no private records. The API verifies signature, issuer, audience, expiry and
email, scopes every SQL operation to issuer+subject, checks write origins,
limits records to 64 KiB, rejects revision conflicts and retains 20 versions per
record. This is not a multi-user sharing feature.

In Cloudflare Zero Trust, create a self-hosted Access application protecting
**your actual hostname `/api/*`**. If your workers.dev hostname cannot use a path-scoped Access application, use a custom Cloudflare domain or protect the entire Worker (which also makes the dashboard private). Restrict Allow to your account email; do not
add a Bypass policy. Copy the team's `TEAM.cloudflareaccess.com` hostname and the
application audience tag. Configure Worker variables `ACCESS_TEAM_DOMAIN`,
`ACCESS_AUD`, `PRIVATE_RESEARCH_EMAIL`. Do not use webhook secrets as API keys.

Using Wrangler authenticated to your Cloudflare account (D1 Edit permission is required for database creation and migrations):

```bash
npx wrangler d1 create yelsky-private-research
```

Add the returned database ID to `wrangler.jsonc` using the structure in
`cloudflare/private.example.jsonc`. Add the `RESEARCH_DB` binding and
`migrations_dir: cloudflare/migrations`, keeping the asset binding and `/api/*`
worker routing. Apply migrations:

```bash
npx wrangler d1 migrations apply yelsky-private-research --remote
```

Migration 0003 creates the shared provider-budget table as groundwork. The OpenFIGI Worker route is wired to the helper only after all approval gates pass; its committed policy remains disabled. The table is not an active quota control until a reviewed Worker deployment binds this same D1 database and all policy gates are approved. It does not meter manual provider-account requests outside YELSKY.

Review the exact configuration before deploying. No remote database or Access
application has been created by this code change. Prefer adding identity vars
to the reviewed Wrangler configuration so deployments preserve them. D1 needs
to be bound in that same deployment configuration. Set your Access email policy
before enabling private storage.

Once deployed, open **Data & coverage → Private research storage**. Sign in, then
explicitly upload browser records or download saved records. On a new device,
download before uploading so existing data is not overwritten. Downloads replace
matching local records only after confirmation. Cloud saves are manual, not
background sync. Watchlists, notes, presets, reviews and explicitly saved model
drafts are supported. Model drafts preserve their source snapshot and warn when
applied to a newer one. The data is private by access control, not end-to-end
encrypted; your Cloudflare administrators can access database contents. Version
rows are retained for recovery; user-facing version browsing remains future work.

### 3. Monitoring and recovery

`Monitor published research freshness` checks refresh.json twice hourly when
`ENABLE_PUBLIC_REFRESH=true`, independently of the build. It rejects incomplete,
future or more-than-three-hour-old builds. Monthly economic observations are
not judged by this build-age limit. Build failures always write a run summary.
To opt into issue notifications, set repository variable
`ENABLE_REFRESH_ALERTS=true` and watch repository issue notifications. The
workflow creates/comments on one failure issue; it does not email arbitrary
recipients or expose provider exception URLs. Resolve the issue after recovery.

For an outage: inspect the failed run, check provider statuses/quotas and SEC
archive validation, rerun with deploy unchecked, inspect the artifact and only
then deploy. The previous public deployment survives failed builds. Local
promotion also retains `data/site.previous`. For rollback, use Cloudflare's
Worker deployment history to select the known-good version, then rerun the
health workflow. Test this procedure on a preview before relying on it.

### 4. Accounting and research controls

Model overview includes source balance-sheet/FCF identities, missing/negative
input checks and explicit analyst-review items for debt definitions, diluted
versus current shares, working capital and financing. Passing an identity is not
an accounting certification. Continue verifying company filings; API data alone
does not validate the accounting mapping. Existing research thesis/evidence and
competitive-advantage review requirements remain in force.

### 5. Backtesting remains data-blocked

Do not run today's listing universe backward and label it an institutional
backtest. Before implementing historical simulation, obtain:

- Historical membership and identifier changes including delisted securities.
- Historical adjusted prices and corporate actions, including delisting outcomes.
- Fundamentals/estimates with original availability timestamps and revisions.
- Macro vintages if economic signals enter the strategy.
- Execution timing, spread, fees, liquidity and rebalancing assumptions.

Store immutable dated provider snapshots and provenance. The current cached
market caps and latest FRED observations do not satisfy these historical data
requirements. No credible point-in-time backtest is claimed by this update.

## Extended FMP research and market-cap diagnostics

### Diagnose the four-company market-cap result first

Run **Actions → Check FMP access → Run workflow** on main after merging. This
workflow makes one request to the documented stable batch endpoint for AAPL,
MSFT and GOOG. It reports endpoint name, HTTP status, categorized failure,
credential-redacted provider message and returned row count. It fails visibly
on denied access, missing keys or an empty result. It does not import SEC data
or deploy anything. Copy its diagnostic output, not the key or raw request URL.
The normal refresh runs this probe only when `FMP_MARKET_CAPS_ENABLED=true`;
otherwise it skips the unentitled market-cap endpoint and uses eligible SEC
estimates instead.

The connector previously stopped after the first failed market-cap batch.
The new connector splits invalid-symbol batches, uses the single-symbol endpoint
for isolated symbols, retries transient failures once within the same request
budget and continues unaffected batches. Credential/plan denial or rate limiting
stops further requests. Rejected rows, missing-symbol samples, request count,
first failures and HTTP statuses are logged without the API key. Cache version
2 invalidates old partial caches. Successfully retrieved caps survive partial
failures; source dates are rechecked. This fixes failure handling but cannot
grant a subscription entitlement or prove the cause of the original failure
without the real diagnostic result. Do not buy an upgrade based only on the
old generic `unavailable` status.

### Scope and request budgets

The existing `FMP_API_KEY` repository secret also enables:

- Annual income statements, balance sheets and cash-flow figures.
- Current outstanding/float shares and separate annual basic/diluted
  weighted-average share counts.
- Annual analyst estimates and analyst counts where supplied.
- A seven-day-lookback / thirty-day-forward earnings calendar.
- Earnings-call transcript dates; full text is served privately as described below.

`FMP_RESEARCH_SYMBOLS` is a repository variable, default **AAPL,MSFT,GOOG**.
This selected-company scope is explicit in Data & coverage; it is separate from
the full screening universe. Up to 20 configured symbols are accepted.
`FMP_RESEARCH_MAX_REQUESTS` defaults to 30 and is capped at 200 per run. One
calendar request plus six endpoints per uncached company uses 19 requests for
the three default symbols. Market-cap requests have their separate budget and
the access probe uses one additional request. Confirm aggregate account quotas,
endpoint availability and intended display rights before expanding scope.

Company endpoint responses cache for up to 24 hours; calendars refresh after
one hour. Each record retains its retrieval timestamp. Plan denial is cached;
transient errors and exhausted budgets are not treated as valid cached data.
After changing a key or plan, select **Refresh extended FMP research cache for
this run** in Run workflow. A persistent FMP_FORCE_RESEARCH_REFRESH variable is
also supported but should be cleared after one diagnostic run to avoid repeated
paid requests. Rate limiting stops new research requests for that run.

### Dashboard behavior and accounting distinctions

Open a loaded company in Financial models → **Extended research**. Provider
figures, annual consensus forecasts and share counts display with source dates,
currency and endpoint availability. Same-period comparisons require USD and
matching fiscal dates. Source statements do not overwrite SEC facts, and their
share counts are not silently substituted for verified valuation shares.
Current shares outstanding and fiscal weighted-average diluted shares are
separate concepts. Signed capital expenditure is kept as supplied by FMP.
Annual consensus estimates are neither NTM estimates nor a history of revisions.
Unknown currency is labeled rather than assumed USD. Exported Excel sections
include source/provenance and exclude private transcript text.

News & events includes the earnings calendar, filtered by ticker and watchlist.
Future events withhold actual results. Surprise percentages require a nonzero
estimate and an actual result; unavailable is not zero. Calendar dates may move.

### Private transcript activation

Keep the Cloudflare Access/D1 setup from the previous phase. Apply the new
`0002_provider_cache.sql` migration:

```bash
npx wrangler d1 migrations apply yelsky-private-research --remote
```

Add **FMP_API_KEY as an encrypted Worker secret** in Cloudflare as well as the
existing GitHub repository secret. They are different execution environments.
Alternatively, use the interactive prompt without putting the value in a command:

```bash
npx wrangler secret put FMP_API_KEY
```

The authenticated `/api/fmp/transcript` route validates the selected symbol,
fiscal year and quarter, enforces provider entitlement, bounds response size,
redacts echoed credentials and caches usable transcripts per verified account
for 24 hours in D1. Full text is not embedded in public assets or stored in the
public site artifact. The reader supports paragraph search and a private text
download. Public automated transcript publication is not implemented. Missing
Access, database configuration, secret, migration or plan access is reported
explicitly. No remote configuration or live subscription test was possible from
the implementation workspace.

## SEC-based estimated market-cap fallback

This fallback uses existing SEC bulk archives and your existing Massive EOD key;
no additional paid key is introduced. Actual split-endpoint entitlement must
still be checked on the next live run. FMP market caps that pass the existing
30-day validation retain priority.

Bulk import now retains **DEI EntityCommonStockSharesOutstanding** point facts
from 10-K/10-Q filings and amendments, in `shares` units. Weighted-average/basic
or diluted EPS denominators are never substituted. Annual USD financial coverage
is still counted independently, so share-only records do not inflate it.
Conflicting source contexts are recorded before SQL key deduplication can hide
them. The SQL database schema creates the new local conflict table automatically.

For each missing market cap, the fallback requires:

- One current listed security for the CIK, an unambiguous ticker and matching
  single-ticker mapping in the latest imported SEC submissions observations.
- A common-stock/share security name without class, ADR/ADS, depositary,
  ordinary-share, unit, warrant or preferred-share ambiguity.
- A positive integral DEI share count observed at most 90 days before the price,
  with the filing available before the price day. Same-date conflicting counts
  are rejected rather than summed or chosen by size.
- A positive unadjusted USD close, one to seven days before the report cutoff.
- Complete stock-split coverage from the share observation through the price.

The stock-split connector requests a 120-day Massive reference window ending on
the EOD price date, paces requests by 13 seconds, caches for 24 hours and limits
pagination to five pages. Bad/incomplete/denied split coverage withholds estimates.
Split-day share observations, duplicate split dates, and splits preceding the share filing (possible retrospective restatement) are rejected. Forward
and reverse split ratios adjust the reported share count before multiplication
by the unadjusted close. The result is still an **estimate**: issuance, buybacks,
conversions and other capital changes after the share date are not modeled.
A single observed ticker is not a legal certification of single-class capital;
verify original filings before relying on an estimate.

The combined cap CSV feeds both saved screens and report inputs. Data coverage,
company briefs, model overview, relevant score badges, comps, research CSV and
model-source notes disclose estimated inputs and dates. **Exclude SEC-based cap
estimates** is available in Scan builder and saved criteria. Reported point shares
never auto-fill verified diluted valuation shares.

`refresh.json → market_caps` records combined availability, `fmp_available`,
`sec_estimated`, `split_status` and `fallback_rejections` alongside FMP status and
diagnostics. FMP entitlement errors remain visible even if estimates improve
coverage. No full-universe coverage or particular stock-selection count is
promised. Current security mappings and newly retrieved action data are not a
point-in-time historical security master; do not use this as a backtest dataset.

After merging, start a **new** refresh on main with deploy unchecked. Inspect
`sec_estimated`, `split_status` and exclusions, then verify several share counts,
prices and split adjustments against original filings before publishing. No
live key or full SEC archives were available in the implementation workspace.

## Macro charts and news layout

No additional API key is required. After merging, refresh the report to retrieve
longer FRED history and provider image/summary fields, then inspect the artifact
before deployment. Existing FRED snapshots with only fourteen observations can
still render but do not gain older history until a new FRED fetch succeeds.

FRED requests now retrieve up to 2,500 observations over six years per series,
still using eight series requests. Valid numeric observations retain source
dates; missing `.` observations are tracked separately so charts do not bridge
those gaps. CPI YoY uses the same month one year earlier and is distinct from
the index level. The dashboard offers 3M, 1Y, 3Y and 5Y windows, category filters,
hover and keyboard inspection, source links and observation tables. Axis scales
adapt to the selected period and are disclosed. GDP is in billions of chained
dollars; consult FRED for its current base year. Nothing is a rate forecast.

News displays up to nine cards initially, with a lead story, topic filters,
timeframe controls and load-more pagination. Priority boosts actual watchlist
mentions, then headline event type and publication recency. It is an inspectable
keyword heuristic, not verified market importance or an analyst recommendation.
Latest-first remains available. Provider statuses and method details are in
Sources & priority method. Earnings and filings are separate expandable panels.

Massive `image_url`/description and Finnhub image/summary fields are optional;
missing images, expired URLs and image errors fall back to a neutral topic
illustration. Only HTTPS URLs without embedded credentials or API-key query
parameters are retained. Images are requested directly by the browser with no
referrer, not copied into public artifacts or proxied by the Worker. Public
image display remains subject to provider/publisher permissions. Headline text,
short summaries and source timestamps stay visible without images.

## Research terminal release

### In-site SEC 10-Q reader

The generated snapshot includes `filing-index.json`. **Research terminal → 10-Q filing** shows selected standardized facts from the latest eligible 10-Q with exact accession, filing date, SEC tag, unit and period basis. It also shows the separate share-count observation used for a SEC-based market-cap estimate. A point-in-time outstanding share count must not be substituted for diluted weighted-average EPS shares or a current valuation denominator. The extract does not contain issuer-specific XBRL tags, acquisition footnotes, MD&A, risk factors or every filing table.

The full-document button uses the public Worker route `/filings/{CIK}/{accession}`. It resolves only the latest 10-Q or share-count source filing named in the published index, retrieves the SEC primary HTML document, caches it for one day, and returns a restrictive sandbox/CSP response for an in-site frame. Configure a Worker secret named `SEC_CONTACT` with a truthful name and email used for SEC requests (for example, `Researcher research@example.org`). The automated deployment passes the existing GitHub Actions `SEC_CONTACT` secret to the Cloudflare Worker; verify it is present in the deployed Worker. For manual deployments, run `npx wrangler secret put SEC_CONTACT`; enter the value through its prompt, not into Git or a shell command line. Then deploy the Worker and validate one complete 10-Q and one share-count source on the public hostname. SEC access can fail from Cloudflare egress; if so, the page reports unavailability and retains the original SEC link. This route is not a general SEC archive proxy. Do not describe the complete-document reader as operational until the deployed test succeeds.

Regenerate the site after merging to include `terminal.js` and `terminal_math.js`. They are bundled resources, not separate third-party services. The existing provider keys suffice for the published snapshots; automatic daily chart histories and paid data are not added by this release.

Terminal settings, price rules and named views live under `yelsky.terminal.*` in this browser and are not in the account sync allowlist. The paper ledger and per-decision investment journal records are eligible for explicit private account sync. No records are embedded in public assets. Chart CSV imports stay in memory. Export transactions before clearing browser storage. Price rules only evaluate when opened; they do not run while the browser is closed. The ledger does not automatically adjust splits, dividends or currency and is unsuitable for performance attribution until reconciled.

Checks: `node tests/test_terminal_math.cjs` and `python3 tests/browser_terminal.py`, in addition to the existing suites. Full implementation/dependency inventory: `docs/terminal-feature-map.md`.

## Massive price denials and degraded refreshes

A denied grouped-daily request can reflect key/endpoint entitlement or the plan's permitted data timeframe. It does not establish which cause applies without the response. An explicit timeframe/recency HTTP 403 triggers a bounded lookback to earlier weekdays. A generic 403 permits one conservative previous-weekday probe because the same Stocks Basic key was observed to receive 403 for November 17 but 200 for November 16. Explicit invalid-key/endpoint/subscription denials, 401/402 and rate limits do not trigger the generic probe. Requests are spaced 13 seconds and capped at five. Do not automatically upgrade a plan.

The workflow restores the previous EOD cache before fetching and saves validated price files. `research.massive --allow-unavailable` records a structured `massive-status.json`: `available`, `cached` after a provider failure with usable prior prices, or `unavailable` if none are usable. Prior prices retain their actual date and the existing one-to-seven-calendar-day eligibility limit. Expired prices are not used. A provider failure does not stop fundamental/news updates; price-dependent screens may consequently have reduced or zero coverage. A malformed payload or corrupt usable cache still fails the build. Plain `python3 -m research.massive` remains strict by default.

`refresh.json.price_refresh` and Data & coverage expose provider status, HTTP status and effective price date. The scan price strip flags cached/unavailable provider refreshes. No raw error bodies or authentication data are published. Existing deployed files are unaffected until a new build is explicitly deployed (or a configured scheduled deployment succeeds).

After merging, start a **new** workflow on `main` with deployment unchecked. Rerunning an old failed run uses its old code. Inspect the new price status and coverage before deployment. Cached history first becomes available after a successful run has saved it; the first run after this fix may report prices unavailable.


## Publisher permissions for the news reader

Confirm public web display rights for each provider’s headlines, summaries and images under the account’s actual agreement. For a full article, obtain authorization that covers distributing its plaintext in a publicly downloadable site snapshot. Put approved records in `data/raw/market/authorized-articles.json` in the build’s data root. The optional file maps the exact published article URL to a record with `public_display_authorized` set to `true`, `text` containing the approved plaintext, `credit` containing the required attribution, and `display_until_utc` containing the expiry as an ISO timestamp with timezone. The build includes only matching, approved, unexpired records alongside current feed headlines. The reader checks expiry again when opened. Remove expired or revoked text from the manifest and rebuild to remove it from the public snapshot. Previously downloaded copies may persist.

## Private research library pilot

The earlier pilot archive remains supported for comparison: `python -m research.brain /path/to/YELSKY_BRAIN_PILOT.zip --out /path/to/private-index.json`. Use the **Full private Brain text export** procedure below for the complete 153-file library. Keep the ZIP and JSON outside public site assets and the repository. The imported index stays in this browser using IndexedDB; **Remove saved library** clears it. Confirm the original PDF page before quoting extracted text in a report. The decision panel uses the published snapshot and cannot refresh SEC or market data itself.

Brain learning uses browser-local, dated decision records. New published snapshots recheck saved evaluations and display any revised classification without changing the original. Outcome comparison waits until the saved review date and a later close. The user verifies corporate actions before feedback contributes to a bounded margin increase. After at least ten verified long-candidate outcomes and five verified rejected or watchlist outcomes with recorded costs, chronological training outcomes can propose a 5 or 10 percentage point margin increase from median absolute base forecast error. Training outcomes must predate the first holdout decision. Later holdout outcomes must show fewer net losing cases while retaining a winning case; excessive missed winners among rejected ideas block the change. The increase is capped at 50% and never decreases the requested margin. This is a simple calibration rule, not trained machine learning. News uses ticker-tagged provider headlines and summaries in the published snapshot. Review the original publisher story and filing before accepting an event as material.

## Additional calendar feeds

The scheduled `python -m research.fmp_research` command now attempts FMP `economic-calendar` and `dividends-calendar` using the existing `FMP_API_KEY`. Both use the shared `FMP_RESEARCH_MAX_REQUESTS` budget and hourly cached calendar responses. The import window is seven days back and thirty days forward. The dashboard shows separate access-denied, rate-limit, unavailable, empty, and budget-exhausted states. Verify endpoint entitlement under the deployed account. No new API key is required. The live endpoints and account access remain unverified from the development workspace. Dates are shown at day precision; economic release times and event units should be checked with the originating statistical agency.


### Authenticated AI drafts and private memory

Configure `OPENAI_API_KEY` as a Cloudflare Worker secret. `OPENAI_MODEL` is an optional Worker variable (default `gpt-4.1-mini`). The `/api/ai/research` and `/api/ai/market` routes require a Cloudflare Access session and the approved account identity; a D1 binding is needed for private account storage, but not for these AI drafts. the client sends selected published facts, selected private passages, dated headlines and the user's question only after **Draft cited research** is clicked. The returned text is an unverified memo for human review. Do not place the key in the repository, browser storage or chat. Check actual provider availability, cost and output before relying on deployment.

**Upload browser research** and **Download private research** explicitly sync Brain decision notes and the paper ledger through the existing D1 owner-scoped records. Imported research passage text stays in this browser until removed or site data is cleared; it is not sent through account sync. Server records retain bounded version history; this is not real-time multi-device merge. The current historical-price import is browser-local and its adjustment policy is user-attested. A licensed, verified multi-day feed and corporate-action coverage are still required for portfolio beta, drawdown, point-in-time backtests or automatic adjusted-history charts.

The AI draft now receives a bounded evidence packet containing selected annual and 10-Q facts, dated news, selected Brain passages and server-checked base/bear arithmetic. It lists the reference IDs supplied to the model. This is retrieval from the published snapshot and user-selected private index, not autonomous live SEC or publisher retrieval. Verify citations against the original sources.

Broad-market questions use a separate public `market-evidence.json` asset built with each site snapshot. It contains dated FRED observations, one close for each available broad ETF, a small set of dated news summaries, and explicit coverage gaps. The browser searches its imported private Brain index and selects up to eight relevant passages across sources; only those passages are sent after **Draft cited AI answer** is clicked. The authenticated `/api/ai/market` route reads the published asset itself and rejects a mismatched snapshot. **Review evidence** works locally even when account storage or the AI provider is not configured. No crash probability or live market state is inferred from a single close.

### Selected-company historical prices

`python3 -m research.massive_history` requests up to five configured `MASSIVE_HISTORY_SYMBOLS` through the Massive daily aggregate endpoint with `adjusted=true`. The refresh workflow caches its validated response for the day. A denied or malformed endpoint leaves history unavailable and does not block the financial refresh. Published rows keep the source, exact dates, provider adjustment flag, and `verified: false`; the chart does not treat provider adjustment as independently reconciled corporate actions. The sample does not establish universe-wide historical coverage, total returns, delisting outcomes, or point-in-time estimates.

### Full private Brain text export

From the repository root, install `pip install -e '.[brain]'` and run `python3 -m scripts.build_private_brain --uploads-root /private/uploads --out /private/yelsky-brain-complete-index.json`. The uploads directory may contain nested folders; the script locates the named files, verifies the 52 original PDF hashes and six data-file hashes, checks the complete export inventory, and includes three supplemental PDFs plus 14 policy, note, and inventory text files. It produces 153 readable file entries and 9,411 passages for the current supplied corpus, including all six spreadsheet and CSV cell extracts. It fails before writing an index if any required source is missing or altered. The **Source files** panel reads extracted PDF and Markdown text and all worksheet rows; it does not reproduce PDF images or spreadsheet formatting. Keep the JSON outside `data/site/` and the repository; import it through Investment Brain in the browser. Inspect originals before citing tables or formulas. The raw `chunks.jsonl` is represented by the indexed passages and remains with the private uploads for audit.


## Investment journal and DCF transfer

An operating-company DCF with valid assumptions, reviewed net debt and verified diluted shares can send its bear and base per-share scenarios into Investment Brain. The original snapshot, method and assumptions accompany the resulting evaluation; the analyst still reviews filings, citations, news and risk before saving. Other sector and peer models are not transferred automatically.

The separate Investment journal records a dated pre-order decision, source references, price observation, benchmark, horizon, counter thesis and review trigger. A manually entered broker-confirmed buy is attached only after the original decision; it does not execute or verify an order. Each local record uses its own `yelsky.investment.<id>` key so a manual private-account upload stays below the Worker per-record limit. Reconcile actual account statements separately before publishing performance. Use the fictional sample case in `docs/SAMPLE_RESEARCH_CASE.md` to practice without creating a real recommendation.
