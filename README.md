# YELSKY HOLDINGS

First working local version: discover exchange-listed common-share candidates, ingest SEC filings and annual XBRL financials, screen by quality, growth, or value, and open a standalone research dashboard. Python 3.11+, SQLite and the standard library are enough. No paid API key is required.

## Quick start in GitHub Codespaces

From `/workspaces/yelsky-holdings`, run:

```bash
export SEC_CONTACT='Michael Yelizarov michael.yelizarov@icloud.com'
python3 -m unittest discover -s tests -v
python3 -m research.cli sync-tickers
python3 -m research.cli build-universe
python3 -m research.cli ingest-candidates --limit 25 --offset 0
python3 -m research.cli research-report --out data/exports/research.html
```

Download `data/exports/research.html` from the Codespaces explorer and open it in a browser. Alternatively, run `python3 -m http.server 8000` in Codespaces and open the forwarded port at `/data/exports/research.html`. Its companion `data/exports/research.csv` holds the screen results. No server is needed for a downloaded file, and there is no manual company selection.

The dashboard opens on the quality screen with only covered companies shown.
Switch between quality, growth, and value; filter by SIC group or coverage;
search by name or ticker; and page through the results. Selecting a company
opens its metrics, screen status, and SEC filing evidence. Download CSV exports
the full report, including candidates that still need data.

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
python3 -m research.cli research-report --as-of 2026-11-15 --market-caps my_market_caps.csv --out data/exports/research.html
```

The value screen needs an as-of market cap from within 30 calendar days, free cash flow and net income. Future market caps are ignored. We do not bundle market prices or liquidity. Confirm the source and usage rights of any market data you add.

### What the scores mean

- **Quality**: operating margin, positive free cash flow, cash conversion (if net income is positive), and liabilities/assets when available.
- **Growth**: annual revenue growth and operating cash flow growth, using operating income growth when cash flow growth is not comparable.
- **Value**: free cash flow yield and earnings yield based on supplied market cap.

Scores are bounded 0–100 heuristics. They rank companies within each screen; they are not predictions or a combined buy list. Missing inputs show a reason instead of a fabricated zero. The dashboard supports ticker/name search, SIC group filter, coverage filter, and company details including SEC tags, filing dates, and accessions. Financial and utility SICs need specialized models and stay unscreened.

## Data and reproducibility

`sync-tickers` archives a current SEC CIK/ticker discovery map. `build-universe` archives Nasdaq Trader `nasdaqlisted.txt` and `otherlisted.txt`, joins exact SEC tickers, and writes `data/exports/universe.csv`. It marks explicitly named common/ordinary shares with one SEC match as `candidate_common`; ETFs, funds, warrants, units, preferred shares, and test issues as `excluded`; unclear names, acquisition companies, missing or ambiguous mappings as `review`. Review candidates before treating them as verified securities. Snapshot IDs derive from directory files, SEC map and classifier version.

`ingest-candidates` imports recent SEC submissions and XBRL companyfacts, skipping CIKs with already loaded filings and facts. The SQLite database and raw cache are under `data/` and excluded from Git. Use `--db` and `--cache` **before** a subcommand to select paths; `--offline` replays cached SEC responses. A real contact email is required for SEC requests; the client enforces a 0.2 second minimum interval and retries temporary server failures. For an all-issuer rebuild, prefer SEC bulk data rather than thousands of individual API calls.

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
