# Public portfolio reports

YEL-EQUITY-001, YEL-EQUITY-002, YEL-EQUITY-004, YEL-EQUITY-005 and YEL-EQUITY-035. In Investments select an issuer and load a permitted private JSON extract in Issuer disclosures. The [existing version and identity rules](ISSUER_DISCLOSURES.md) apply. No index redistribution, fund classification service or vendor feed.

Use analysis Holdings. Each full public version has public true, portfolio ID, kind (Index, Institution, Hedge fund or ETF), classification citation, basis, currency, period (as-of date), released, mapped (date identity became known), instrument (historical security ID for the selected issuer), complete boolean and positions. Verify identifiers against the issuer at the period date. A manager filing alone does not establish hedge fund status. Use explicit source evidence. A filing date precedes or equals its public release. Supply normalized restated portfolios after reconciling supplemental amendments.

Each position has unique security ID, weightPct on a documented common long-only denominator and shares or null. The issuer row reports weight and shares when included. Index membership is dated only. Do not carry it forward. Maximum 30 portfolio-period pairs and 25,000 lines across versions. Use the same stable security mapping, including share class, throughout.

Overlap compares the latest known reports for non-index portfolios on a common period, denominator, currency and issuer instrument. Sum the minimum weight of each shared positive position. Each complete long sample must total 100% within 0.0001 percentage points. Keep incomplete disclosures, unreported shorts, derivatives and partial manager reports out of total portfolio comparisons. Do not assume 13F covers an entire fund. A missing line does not establish a zero position.

## Reproduce

Run `node tests/test_portfolio_reports.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_portfolio_reports.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/portfolio-reports.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
