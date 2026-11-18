# YELSKY HOLDINGS

Local equity-research workbench: discover listed common-share candidates, ingest SEC filings and annual XBRL facts, save configurable percentile screens, inspect a standalone dashboard, test a historical price CSV, and generate editable Excel operating or sector valuation scenarios. Core screening uses Python 3.11+, SQLite and the standard library. Excel generation requires the optional `openpyxl` package. No paid API key is required for the SEC workflow.

## Quick start in GitHub Codespaces

From `/workspaces/yelsky-holdings`, run:

```bash
export SEC_CONTACT='Michael Yelizarov michael.yelizarov@icloud.com'
python3 -m pip install -e '.[modeling]'
python3 -m unittest discover -s tests -v
python3 -m research.cli sync-tickers
python3 -m research.cli build-universe
python3 -m research.cli ingest-candidates --limit 25 --offset 0
AS_OF=$(date -u +%F)
python3 -m research.cli run-screens --as-of "$AS_OF"
python3 -m research.cli research-report --as-of "$AS_OF" --out data/exports/research.html
python3 -m research.cli build-model AAPL --as-of "$AS_OF" --out data/exports/models/AAPL.xlsx
```

Download `data/exports/research.html` from the Codespaces explorer and open it in a browser. Alternatively, run `python3 -m http.server 8000` in Codespaces and open the forwarded port at `/data/exports/research.html`. Its companion `data/exports/research.csv` holds the screen results. No server is needed for a downloaded file, and there is no manual company selection.

The dashboard opens on the quality screen with only covered companies shown.
Switch between configured strategies; filter by SIC group or coverage;
search by name or ticker; and page through the results. Selecting a company
opens its metrics, screen status, and SEC filing evidence. Download CSV exports
the full report, including candidates that still need data.

The strategy weights are in `config/screens.json`; each configured metric is a peer percentile, and incomplete coverage is shown rather than assigned a zero. Available saved screens include quality, growth, value, GARP, deep value, turnaround, a quantitative composite, and a filing-based event monitor. The event monitor ranks recent SEC catalyst-related filing recency; it does not classify the event's merits or estimate event probabilities, so inspect the filings manually. `run-screens` saves the source snapshot, factor values, cohort, score, rank and exclusions. Inspect the strategy-specific CSVs for every candidate and factor component. Company search now offers a source-linked operating-company DCF and an EV/EBITDA exit-multiple scenario; sector models include bank/insurer residual income, a REIT FFO proxy, biotech cash runway plus analyst-entered rNPV, and a utility dividend-discount scenario. These are first-pass, source-limited models, not institutional-grade valuation coverage; review each model's warnings. Full usage and the path to scheduled hosting are in [Operations](docs/operations.md).

Run `ingest-candidates --limit 25 --offset 25`, then `--offset 50`, and so on to process more. You can raise the limit to 100 (maximum 1000). The offset pages through unique CIKs in the latest classified universe, not the whole SEC ticker map. Re-run a page to retry failures. Inspect the command's `failures` array: a batch can partially succeed. Record the listing snapshot ID because offsets may shift after a new universe build. The tool does not fetch all 4,000+ candidates in one command by default.

`batch-ingest` remains available to sample the broader SEC ticker map. Its `--sic-prefix` filter reads submissions for new CIKs before it can filter. `ingest-candidates --sic-prefix 35` only includes issuers whose SIC has **already** been loaded. To view a machinery SIC subset after ingestion:

```bash
python3 -m research.cli research-report --sic-prefix 35 --out data/exports/machinery.html
```

### Optional value screen

Supply a CSV of verified, dated market capitalizations in USD:

```csv
ticker,as_of,market_cap_usd
AAPL,2026-11-14,3000000000000
```

This number is illustrative, **not a live quote**. Then run:

```bash
python3 -m research.cli run-screens --as-of 2026-11-15 --market-caps my_market_caps.csv
python3 -m research.cli research-report --as-of 2026-11-15 --market-caps my_market_caps.csv --out data/exports/research.html
```

The value screen needs an as-of market cap from within 30 calendar days, free cash flow and net income. Future market caps are ignored. We do not bundle market prices or liquidity. Confirm the source and usage rights of any market data you add.

### What the scores mean

- **Quality** default: estimated ROIC (30%), FCF consistency (25%), operating margin stability (20%), liabilities/assets (15%), and cash conversion (10%).
- **Growth** default: one-year revenue growth (30%), three-year revenue CAGR (25%), operating cash growth (20%), gross margin (15%), and one-year FCF growth (10%).
- **Value** default: FCF yield (30%), earnings yield (25%), EBITDA yield (15%), liabilities/assets (20%), and cash/assets (10%); market cap must be supplied and dated.

Saved scores are bounded 0–100 peer percentile rankings. Observed weights are renormalized if the configured minimum coverage is met; otherwise the candidate has an exclusion reason. They are research priorities, not predictions or a combined buy list. Without `run-screens`, the earlier heuristic screen remains as a labeled fallback. The dashboard supports ticker/name search, SIC group and coverage filters, and company details with factor percentiles, tags, filing dates and accessions. Banks, insurers, REITs, pre-revenue biotech and utilities need separate models and stay outside generic runs.

## Data and reproducibility

`sync-tickers` archives a current SEC CIK/ticker discovery map. `build-universe` archives Nasdaq Trader `nasdaqlisted.txt` and `otherlisted.txt`, joins exact SEC tickers, and writes `data/exports/universe.csv`. It marks explicitly named common/ordinary shares with one SEC match as `candidate_common`; ETFs, funds, warrants, units, preferred shares, and test issues as `excluded`; unclear names, acquisition companies, missing or ambiguous mappings as `review`. Review candidates before treating them as verified securities. Snapshot IDs derive from directory files, SEC map and classifier version.

`ingest-candidates` imports recent SEC submissions and XBRL companyfacts, skipping CIKs with already loaded filings and facts. The SQLite database and raw cache are under `data/` and excluded from Git. Use `--db` and `--cache` **before** a subcommand to select paths; `--offline` replays cached SEC responses. A real contact email is required for SEC requests; the client enforces a 0.2 second minimum interval and retries temporary server failures. For an all-issuer rebuild, prefer SEC bulk data rather than thousands of individual API calls.

`bulk-ingest` accepts the SEC nightly `submissions.zip` and `companyfacts.zip` files for the full candidate universe. It imports a selective seven-year set of annual standard tags plus recent selected catalyst filings, records ZIP fingerprints and individual source hashes, and reports CIKs without XBRL. See [Operations](docs/operations.md) for the official URLs and commands. Its nightly data is a snapshot, not a streaming feed.

Annual metric extraction uses `us-gaap` USD facts in 10-K and 10-K/A, periods of 330–380 days, and a prior period 330–400 days earlier. It selects preferred standard tags and the latest observation filed before the decision cutoff. Filing information becomes eligible the **next calendar day**. Open original filings to verify fiscal changes, restatements, industry exceptions and accounting comparability. The SEC submissions endpoint only includes recent filings in its main response; older submission archive files are not fetched by this V1.

`--as-of` filters filing availability; the current universe still consists of today's listings and is **not** a historical security master. Do not use these scores for historical backtesting or assume all listed stocks are included. No historical delisted coverage, market cap feed, liquidity screen or live price charts exist yet. Review Nasdaq Trader data terms before redistributing directory-derived rows on a public site.

### Daloopa data

Daloopa offers standardized, source-linked fundamentals through a commercial
API. Its free plan does not include API access; an API key must be arranged
with sales. This free project continues using SEC facts and does not request or
embed Daloopa credentials. If you later obtain access and appropriate usage
rights, a server-side import can preserve Daloopa source references alongside
SEC facts. Do not put an API key in the standalone HTML or in Git.

Run all tests with `python3 -m unittest discover -s tests -v`.

### Automated site refresh

After downloading the SEC nightly ZIPs, `python3 -m research.refresh --submissions-zip data/raw/sec/submissions.zip --facts-zip data/raw/sec/companyfacts.zip` rebuilds and validates `data/site/`. Preview locally with `python3 -m http.server 8000 --directory data/site`. The included GitHub Actions workflow can rebuild every weekday and deploy only a successful static snapshot to Cloudflare once its secrets and `ENABLE_PUBLIC_REFRESH=true` variable are configured. Start with a manual Actions run and inspect coverage and runtime. [Operations](docs/operations.md) has the exact setup.

This is still a **dated snapshot**, not live quotes. Historical price ingestion is a source-tagged CSV pilot; a permitted automated price feed, durable incremental storage, Next.js front end and browser-based Excel model requests remain production milestones. The current database is not a survivorship-free historical security master; do not publish historical backtest claims from it.


### On-page financial model workspace

Open **Financial models** in the dashboard sidebar to review annual historical statement extracts, edit DCF assumptions, inspect forecast tables and valuation sensitivities, and download a formatted multi-sheet Excel snapshot. Missing data remains visible; unknown debt and diluted shares do not produce an assumed equity/per-share value. Deploy the entire generated site directory so on-demand historical data files are available. See [workspace methodology and limitations](docs/operations.md#financial-model-workspace).


Public refresh builds split screening data into small files to meet Cloudflare's per-asset size limit. The financial model workspace also includes week-to-ten-year financial scenario projections, with explicit assumptions and an Excel worksheet; these are not stock-price predictions.


The refresh workflow can rebuild hourly, reusing unchanged SEC archives. Open dashboards detect newer snapshots while preserving edited model inputs until the user chooses to reload. The **Model templates** tab exposes the implemented company-appropriate valuation methods. Delayed market prices are not yet connected; see the [provider setup and modeling roadmap](docs/market-data-plan.md).


An optional Stocks Basic end-of-day connector reads the GitHub secret `MASSIVE_API_KEY`, fetches grouped daily bars, and publishes dated closes in the dashboard and model exports. Its live account entitlement still requires a successful test with the owner's key; no key or paid plan is bundled. See [Basic setup](docs/market-data-plan.md#basic-plan-end-of-day-connector).


The organized research interface provides a screener, a browser-local watchlist, a financial model workspace, methodology controls, and a dedicated coverage view. It supports light/dark appearance, row density, keyboard search and annual financial trend charts. [Interface design and browser checks](docs/interface-design.md).

For a step-by-step, feature-accurate guide that AI assistants can use to help visitors navigate and research, read [AI user guide](docs/AI_USER_GUIDE.md). The company brief now includes a point-in-time trailing CFO/capex/FCF check when matching interim SEC filings are available; the Scan builder can require positive trailing FCF. Saved strategy scores and DCF defaults still use annual figures.

### Research desk

Open the desk briefing, then configure and run a browser scan against the published
snapshot. Results start hidden, default to the best 50 eligible matches, and can
be saved as criteria or exported. Company briefs include browser-local notes.
News & events combines SEC filing links with an optional hourly Massive stock-news
snapshot; Basic news entitlement must be confirmed with your key. See
[operations](docs/operations.md#research-desk-configurable-scans-and-news).

Finnhub general-market news can also feed **News & events**: add the repository
secret `FINNHUB_API_KEY`. The hourly build combines it with available Massive
headlines and reports each provider's status. No webhook is required. See
[the Finnhub setup](docs/operations.md#finnhub-news-alongside-massive).

The investment funnel adds explicit financial thresholds and separates quantitative
matches from documented analyst research and investment-candidate designations.
Financial models include DCF, a simplified linked three-statement forecast,
comps, bull/base/bear scenarios and saved factor rankings. Missing indicators stay
unavailable. See the [model and funnel definitions](docs/operations.md#institutional-selection-funnel-and-model-suite).

Next-phase connectors: `FRED_API_KEY` adds dated macro observations;
`FMP_API_KEY` adds dated market caps to valuation screens (endpoint entitlement
required). Private Cloudflare Access/D1 research storage, model draft saves,
accounting checks and independent freshness monitoring are implemented with
explicit setup requirements. Follow [the deployment checklist](docs/operations.md#next-phase-setup-apis-private-storage-and-monitoring).

Extended FMP research adds statements, share counts, annual consensus estimates,
an earnings calendar and private transcripts. It starts with an explicit
three-symbol research scope; full-universe market-cap screening remains separate.
Use **Check FMP access** to get redacted HTTP diagnostics before changing plans.
See [setup and limits](docs/operations.md#extended-fmp-research-and-market-cap-diagnostics).

An SEC-reported-share fallback can supply **estimated** market caps where FMP is
missing. It requires eligible single-security mappings, recent DEI share facts,
dated unadjusted closes and complete stock-split coverage. Estimates are labeled,
traceable to filings, and can be excluded from scans. See
[eligibility and validation](docs/operations.md#sec-based-estimated-market-cap-fallback).

The macro dashboard includes interactive FRED charts and CPI index/YoY modes.
The newsroom groups stories by topic and transparent research priority, supports
Latest-first and watchlist views, and shows provider images where supplied.
Earnings and SEC filing monitors remain available in expandable panels.

### Research terminal

Open **Research terminal** for company snapshots, current-screen checks, peer comparisons, annual/custom charts, technical calculations on imported daily prices, chart templates, saved table views, a manual paper ledger and snapshot price rules. `Ctrl/Cmd K` opens workspace/company command search. The terminal's new saved data is browser-local; price rules are not background notifications. See [the complete feature and data-dependency map](docs/terminal-feature-map.md).
