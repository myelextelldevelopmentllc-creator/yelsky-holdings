# Equity Research Lab

Working first milestone: an issuer/ticker discovery snapshot and an SEC EDGAR
submissions and XBRL companyfacts ingestion pipeline. Python 3.11+, SQLite, and
the standard library are enough to run it. No API key or paid service is used.

## Setup

```bash
cd equity-research-lab
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e .
export SEC_CONTACT='Your Name your-real-email@domain.com'
python -m research.cli sync-tickers
python -m research.cli ingest 320193
python -m research.cli batch-ingest --limit 25 --facts --skip-existing
python -m research.cli batch-ingest --offset 100 --limit 100 --skip-existing
python -m research.cli build-universe --out data/exports/universe.csv
python -m research.cli status
python -m research.cli export --out data/exports/sec_ticker_observations.csv
python -m unittest discover -s tests -v
```

Use `--db` and `--cache` before the subcommand to change the default data paths.
`--offline` replays cached responses. `ingest --no-facts` skips companyfacts when
the issuer does not have XBRL facts. A cache response is reused for 24 hours.
Only import CIKs you choose; the program does not request thousands of companies
by default. `batch-ingest` automatically selects CIKs from the latest SEC ticker
snapshot in CIK order. `--limit` bounds the number *examined*, not the number
passing a filter. `--offset 100 --limit 100` examines CIKs 101-200, and
`--offset 200 --limit 100` examines CIKs 201-300. Offsets refer to the current
SEC ticker snapshot and may shift when that snapshot changes; record its hash
before comparing runs. `--limit` is capped at 1000 per run. For example,
`--sic-prefix 35` imports companyfacts
only for issuers whose SEC SIC begins with 35; it still retrieves submissions
for previously unknown candidates. Omit `--facts` to collect issuer metadata
and recent filings first. Use `--skip-existing` to resume without refetching
issuers with previously imported filings and SIC. The SEC recommends nightly bulk archives for an all-issuer rebuild;
this small-batch command is for incremental development, not an efficient
8,000-issuer initial load. SIC is a rough industry code, not a complete sector
taxonomy. A real contact email in the SEC User-Agent is required for network
requests. The 0.2 second minimum interval is deliberately below the SEC's
10 requests per second ceiling. HTTP 429 and temporary server errors are retried.

## Current listing universe (new)

`build-universe` downloads Nasdaq Trader's current `nasdaqlisted.txt` and
`otherlisted.txt` directory snapshots, archives them locally under `data/raw/sec/listings`,
and joins ticker symbols to the current SEC CIK map by exact spelling. You can
instead provide both local snapshots with `--nasdaq-file` and `--other-file`.
It writes `data/exports/universe.csv` with a classification and explicit reason
for every listed security. `candidate_common` requires an explicit common or
ordinary share name, no ETF or test flag, and one exact SEC CIK association.
Known funds, ETFs, warrants, units, preferred shares, and test issues are
`excluded`. Acquisition companies, unclear names, missing mappings, and ambiguous mappings are `review`.
The candidate set is provisional and requires further issuer/security review.

The output reports the directory files' creation times and a snapshot ID
derived from both directory file hashes, the SEC snapshot ID, and the
classifier version. To export
just candidate common shares, or a SIC prefix after company submissions are
ingested, run:

```bash
python -m research.cli export-universe --snapshot SNAPSHOT_ID --classification candidate_common --out data/exports/candidates.csv
python -m research.cli export-universe --snapshot SNAPSHOT_ID --classification candidate_common --sic-prefix 35 --out data/exports/sic35.csv
```

SIC comes from SEC issuer submissions and is absent for unprocessed issuers.
This file is for internal research; review rights before posting exchange
directory-derived rows publicly. A current directory snapshot cannot support
historical backtesting, and ticker-only joins can miss valid listings. The
classification does not yet apply market cap, liquidity, financial factors,
or investment strategy scores.

## Data model and current scope

`issuers` uses zero-padded CIKs. `security_observations` stores each source
snapshot and ticker/exchange association separately from issuers, labeled
`unverified`. `filings` stores recent SEC submissions with accession, form,
filing/report date and acceptance time. `financial_facts` stores taxonomy, tag,
unit, period, value, accession, filed date, fiscal labels, frame, and source hash.
`sources` records the raw-response hash, URL, cache path, and retrieval time.
The raw JSON cache and database are local and intentionally excluded from Git.

The SEC's `company_tickers.json` is an **incomplete discovery map**, not a
verified U.S. common-stock universe. It cannot determine ETF exclusion,
tradability, market cap, liquidity, or past listing status. Exports are explicitly
named ticker observations. Do not publish them as ranked stocks or use them as
historical security master records. The submissions endpoint contains only
recent filings in the main response; `older_files_remaining` counts archive
files yet to ingest. SEC companyfacts includes only eligible standardized facts,
not every line in every filing. Generic accounting tags are not interchangeable
across all business models.

For historical analysis, filter facts on `filed_date <= decision_date`, retain
all accession versions, and apply a conservative availability lag (at least the
next trading session unless acceptance time is verified). This is necessary but
not sufficient to eliminate look-ahead bias. The current ticker snapshot cannot
be used to remove survivorship bias. Fact tags can change, facts can be restated,
periods and units differ, and some XBRL facts lack `frame` or `start`.

## Next work

1. Reconcile a dated exchange listing snapshot with SEC CIKs. Explicitly
   classify common shares, funds, warrants, preferred shares, and unmatched
   securities; review Nasdaq Trader terms before redistributing its data.
2. Build historical identifiers and a delisted-security source suitable for
   backtests. Do not backtest against the current SEC ticker snapshot.
3. Add metric definitions with tag priority, fiscal-period normalization,
   accounting validation, and sector exceptions. Then add strategy screens.
4. Validate market data source coverage, adjustment policy, and public display
   rights before adding market cap, dollar volume, or public price charts.

See [docs/architecture.md](docs/architecture.md) for decisions and limitations.
