# JOLTS release comparison

YEL-MACRO-066 extends the Markets and banking aggregate reader under Macro. Select JOLTS revisions or load a matching local file. This complements the existing official series. The comparison does not refresh automatically.

Use analysis JOLTS revisions, a definition, adjustment SA or NSA, and rows. Each row needs area, category, period YYYY-MM, issued and known ISO dates, source, and Openings, Hires, Separations, Quits, Layoffs and Other. Each measure is a pair of level in thousands and published rate in percent, with null for either missing value. Separations means total separations. Layoffs includes discharges. Other means other separations. Do not sum rounded pieces to reconstruct a suppressed total. Use one consistent definition and adjustment per file.

The first and latest eligible releases are compared within the same area, category and completed month. First means the earliest supplied eligible release. The cutoff includes the known day. An older delayed receipt cannot overwrite a newer publication. Rates change in percentage points. Stock and flow denominators stay distinct. A missing pair member withholds its revision.

## Numerical reference

BLS seasonally adjusted total nonfarm, September 2026. See Table A and Tables 4–6 of the [3 November release](https://www.bls.gov/news.release/archives/jolts_11032026.htm) and [1 December release](https://www.bls.gov/news.release/archives/jolts_12012026.htm). The test assumes same-day receipts for this published-vintage comparison and separately tests delayed knowledge.

| Measure | First (000s) | Revised (000s) | Rate change (pp) |
|---|---:|---:|---:|
| Openings | 7,523 | 7,525 | 0.0 |
| Hires | 5,402 | 5,469 | 0.0 |
| Total separations | 5,319 | 5,400 | +0.1 |
| Quits | 3,365 | 3,434 | +0.1 |
| Layoffs and discharges | 1,641 | 1,657 | 0.0 |
| Other separations | 313 | 308 | 0.0 |

Run `node tests/test_labor_vintages.cjs` and `python3 tests/browser_labor_vintages.py http://127.0.0.1:PORT/` against a loopback browser_financials fixture. Optional second argument saves the [synthetic desktop capture](design/review/labor-vintages.png). Full automated series and vintage coverage, independent QA and release remain open.

## Published observations without a file

Use Macro → Official series or View published JOLTS in the comparison reader. The public series response also supplies the monthly labor table. No private browser grant, upload or additional provider request is required. Choose a month to compare with the immediately preceding calendar month. Levels are in thousands, rates in percent and changes in rates in percentage points. Empty cells indicate gaps. Published BLS rates are never derived from counts.

The 19 December 2026 archived response contains four October levels. The expanded refresh can supply all six seasonally adjusted levels and their rates after Worker validation and publication. A single snapshot cannot establish earlier release vintages. Use the optional authorized comparison file for that analysis. Private data stays separate.

Run tests/browser_online_labor.py against a loopback fixture, optionally supplying the public checked/series JSON receipt as a second argument. The latter exercises the actual four-level snapshot without contacting providers.
