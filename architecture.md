# Architecture and source notes (2026-11-15)

The proposed full platform is sensible as a long-range roadmap, but its first
milestone cannot honestly generate value, growth, and quality rankings. SEC
companyfacts supplies financial disclosures, not complete listings, historical
prices, security classifications, or freely redistributable market data. This
implementation establishes immutable source snapshots and issuer/fact provenance
before constructing investment factors.

The SEC provides unauthenticated `submissions/CIK##########.json` and
`api/xbrl/companyfacts/CIK##########.json`. The former has recent filing arrays
and references to older files. The latter contains standardized XBRL facts,
multiple units and filing versions. The SEC advises bulk archives for very
large imports. The request client identifies a real contact, caches responses,
limits request rate, and retries transient errors.

The ticker map is a weak CIK-to-ticker association and is never labeled as an
eligible common-stock universe. A security row has a source snapshot and
classification `unverified`. It does not assert a permanent ticker-to-CIK
mapping; snapshots accumulate. SEC submissions can add an exchange association.

The `sources` table identifies exact downloaded JSON by SHA-256. The latest
URL cache can refresh, while content-addressed `objects` retain each distinct
raw response. Facts retain both report period and filing date, so a later
restatement with a different accession remains separately queryable. Existing
fact rows may be replaced when the same natural key reappears; for a rare
same-accession correction, compare the archived source objects. Filing availability
needs a policy that considers actual acceptance time and market calendar before
backtesting. The SEC map is insufficient to avoid survivorship bias.

Public site output is deferred pending explicit rights review for every market
data feed. SEC data APIs do not support CORS, so the future site should read
precomputed outputs from the Python pipeline, not browser calls to SEC APIs.

Primary sources:

- SEC EDGAR API documentation: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
- SEC developer fair-access guidance: https://www.sec.gov/about/developer-resources
- SEC ticker map limitations and User-Agent FAQ: https://www.sec.gov/about/webmaster-frequently-asked-questions
- Nasdaq Trader symbol directory definitions: https://www.nasdaqtrader.com/Trader.aspx?id=SymbolDirDefs
