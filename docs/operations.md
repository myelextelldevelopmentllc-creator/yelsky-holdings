# YELSKY HOLDINGS: path to an operational research site

This release is a **local, reproducible research workbench**. The HTML output is a dated snapshot. It is not a live market terminal. A public, automatically refreshed site needs durable storage, scheduling, deployment credentials, and a reviewed policy for each data source.

## Run the expanded workbench in Codespaces

From the repository root, after applying the release patch:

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

Edit `config/screens.json` to change strategy weights. Weights for each strategy must sum to 1. Quality, growth, value, GARP, deep value, turnaround, and quantitative composite screens use the available annual factors. Event-driven remains listed as unavailable until a sourced, dated catalyst dataset and event-specific assumptions are available; it must not receive a financial-factor-only proxy score. A run stores its snapshot, cutoff, config, factor values, coverage, peer cohort, scores, ranks, and exclusions in SQLite; its CSV is under `data/exports/`. A missing factor is omitted. The observed weights are normalized to 1 only when the configured minimum weight coverage is met; the CSV and dashboard show the factor percentiles. These are **research priorities**, not predictions.

For an operating-company scenario, copy a JSON file such as:

```json
{"revenue_growth":0.07,"operating_margin":0.18,"tax_rate":0.24,"fcff_to_nopat":0.75,"discount_rate":0.11,"terminal_growth":0.02,"net_debt":1500000000,"shares":100000000,"years":5}
```

Run `python3 -m research.cli build-model AAPL --assumptions assumptions.json --out data/exports/models/AAPL.xlsx`. The workbook has SEC source values and accessions, editable assumptions, forecast formulas, a scenario DCF, and an alternative EV/EBITDA exit-multiple scenario. The multiple is analyst supplied, not a sourced peer-comparable. Missing depreciation/amortization makes EBITDA unavailable unless an analyst supplies a margin. It refuses a generic DCF for banks, insurers, REITs, pre-revenue biotech and utilities. A default discount rate or missing net debt is flagged; without verified shares, per-share value remains blank. The FCFF conversion is a simplified proxy and requires analyst review. Sector-specific bank, insurer, REIT, biotech, cyclical, and distressed models are still not implemented.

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

Open the forwarded Codespaces port or `http://localhost:8000/`. The refresh command downloads a fresh SEC ticker map and both exchange directories, imports the current common-share universe from the local SEC ZIPs, runs all three screens, and builds `data/site/index.html`, `index.csv` and `refresh.json`. It requires at least 1,000 common-share candidates, at least 50% selected annual-fact coverage, directories no older than seven days and saved runs for all three strategies. It retains the previous site if a check fails. These thresholds are first-pass safeguards, not proof that every company's figures are complete. Check `refresh.json` and the source filings before publishing.

For a tiny offline fixture or exploratory run, the CLI accepts `--offline --nasdaq-file ... --other-file ... --min-candidates 1`; this does not meet the public build threshold. You can also preview the validated site with `npx wrangler dev`.

### Automatic Cloudflare deployment

The repository includes `.github/workflows/refresh-site.yml`. It runs a fresh build on a GitHub-hosted runner, uploads a reviewable site artifact, and deploys **only after the build succeeds**. The previous Cloudflare version stays online if a refresh fails. GitHub-hosted runners are temporary, so this first version rebuilds from the SEC bulk files each run; it does not rely on an Actions cache as its database.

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

The engine calculates 20 candidate factors when the needed inputs exist: estimated ROIC, FCF consistency, operating margin stability, liabilities/assets, cash conversion, operating margin, gross margin, net margin, return on assets, one-year revenue growth, three- and five-year revenue CAGR, operating cash growth, one-year FCF growth, FCF margin, capex intensity, asset turnover, cash/assets, earnings yield, and FCF yield. Revenue history, standard SEC tags, and a dated market cap constrain coverage. Estimated ROIC uses available debt, equity, cash and a tax-rate approximation; it should be reconciled against the filing. A five-year CAGR is absent until six comparable annual periods are available. Price observations are stored for coverage evaluation; they are not presumed adjusted or fed into scores.

Financials, insurers, REITs, pre-revenue biotech and utilities receive separate reasons instead of generic scores. Future specialized methods should use sector-appropriate facts (for example, bank capital, REIT FFO, biotech runway) and separate peer groups. Growth, quality and value scores are not combined into a buy signal. GARP, deep value, turnaround, quant and event-driven are **configurable future strategies** once their required facts, catalysts, and event data exist.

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

Search for a company and select its ticker to open editable DCF and EV/EBITDA exit-multiple scenarios. Eligible operating companies use SEC annual facts with the same base assumptions as the Excel model. The multiple is user-supplied, not sourced from market comparables; without reported depreciation/amortization, enter an EBITDA margin or leave this scenario unavailable. Download model CSV exports assumptions, projected cash flows and both valuation scenarios for Excel. It is a numerical scenario CSV, not the formula-based XLSX workbook available through `build-model`. Specialized businesses and stale or missing financials remain unavailable. No live quotes or licensed vendor integrations are implied.

Run `python3 -m unittest discover -s tests -v` and `node tests/test_workbench_js.cjs` to validate. Refresh the generated HTML with `python3 -m research.cli research-report --out data/exports/research.html`. Cloudflare serves the separate validated `data/site` output; use the configured refresh workflow to rebuild and deploy it. Code pushes alone do not publish generated files.
