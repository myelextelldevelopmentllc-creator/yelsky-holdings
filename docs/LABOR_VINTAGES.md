# JOLTS release comparison

YEL-MACRO-066 is in **Macro → Markets, banking, sector exposure and physical activity**. Select **BLS release comparisons** or choose **JOLTS revisions** under Analysis. The published comparison opens without a file or a provider request.

YEL-CORE-008 · YEL-CORE-009 · YEL-CORE-010

## Read a monthly series

Choose **BLS industry**, **BLS measure** and **BLS value**. The country is the United States. Choose the first and last completed month to focus the chart and the table. With **All measures**, the table includes all matches and the chart names the first matching measure. The initial series is total nonfarm openings in thousands.

Select a point or use **BLS observation** with the keyboard. The reader opens the page containing that estimate, highlights its row and shows the bulletin and table. **Show BLS row** moves focus to the selected row. The detail includes the preliminary value, revision and first bulletin when a comparison exists. **Restore BLS defaults** clears search, returns to the latest eligible observations and restores the report cutoff.

**Release history** adds earlier observations to the table. The chart always uses the latest eligible edition for a month. Searching for a preliminary observation can hide the revised row. This creates a gap in the chart and cannot promote a superseded value. Neither gaps nor excluded estimates are interpolated. The selector distinguishes a missing release from a search exclusion. The plot covers completed 2026 months, so a December report lists November as missing in this archive.

**Export BLS series** preserves each selected month, measure, published unit, frequency, source, observation status, revision and publication clock. A gap has a reason and empty numeric fields. **Export BLS rows** covers the full filtered table, including both units and the earlier observations in history mode. These selections do not alter the original archive.

## Published releases

Source · U.S. Bureau of Labor Statistics, Job Openings and Labor Turnover Survey, seasonally adjusted Tables 1–6. The [BLS copyright policy](https://www.bls.gov/bls/linksite.htm) covers the bureau's public-domain statistics. This selection excludes photographs and identifiable third-party materials.

The comparison uses the [BLS archive](https://www.bls.gov/bls/news-release/jolts.htm) for January through October 2026. Each bulletin gives the release time of 10 a.m. Eastern on its first line. Set **Known through** and **BLS time ET** to review that point in time. The initial time of 23:59 includes the chosen day. The date cannot exceed the report date. The cutoff controls the chart, table, source links and both downloads.

The March 13 through September 29 releases occurred at 14:00 UTC (EDT). The November 3 and December 1 releases occurred at 15:00 UTC (EST). The reader uses the America/New_York time zone even when the browser uses another zone. It rejects the nonexistent spring hour. Both occurrences of the repeated autumn hour precede 10 a.m., and the exported cutoff uses the earlier occurrence. These times describe public release eligibility. Individual recipients may receive data later.

For example, on December 1 at 09:59 ET the latest September openings estimate for total nonfarm was 7,523 thousand. At 10:00 the estimate changes to 7,525 thousand and the October preliminary value of 7,739 thousand becomes available.

The selected US groups are total nonfarm, total private, government, federal, and state and local. They overlap. Government includes federal and state and local employers. Use the published totals to avoid double counting or rounding errors.

Each row pairs the seasonally adjusted level in thousands with its published rate in percent. Openings are a stock on the last business day. Hires and separations are monthly flows. The openings rate uses employment plus openings in the denominator. The other rates use employment. Quits, layoffs and discharges, and other separations are components of total separations. In October, the components total 5,201 thousand after rounding. BLS reports total separations of 5,202 thousand.

The **Issued** and **First issued** links open the relevant bulletin. Tables 1–6 correspond to openings, hires, total separations, quits, layoffs and discharges, and other separations. Each month starts with the preliminary estimate. The next bulletin supplies the revised estimate. The comparison stops there. Subsequent annual benchmarking can change historical values. A dash indicates no eligible comparison. A zero indicates no change at published precision.

| Observation | Preliminary release | BLS release ID |
|---|---|---|
| January | [March 13](https://www.bls.gov/news.release/archives/jolts_03132026.htm) | USDL-26-0439 |
| February | [March 31](https://www.bls.gov/news.release/archives/jolts_03312026.htm) | USDL-26-0579 |
| March | [May 5](https://www.bls.gov/news.release/archives/jolts_05052026.htm) | USDL-26-0683 |
| April | [June 2](https://www.bls.gov/news.release/archives/jolts_06022026.htm) | USDL-26-0783 |
| May | [June 30](https://www.bls.gov/news.release/archives/jolts_06302026.htm) | USDL-26-1123 |
| June | [August 4](https://www.bls.gov/news.release/archives/jolts_08042026.htm) | USDL-26-1289 |
| July | [September 1](https://www.bls.gov/news.release/archives/jolts_09012026.htm) | USDL-26-1432 |
| August | [September 29](https://www.bls.gov/news.release/archives/jolts_09292026.htm) | USDL-26-1547 |
| September | [November 3](https://www.bls.gov/news.release/archives/jolts_11032026.htm) | USDL-26-1630 |
| October | [December 1](https://www.bls.gov/news.release/archives/jolts_12012026.htm) | USDL-26-1744 |

From December 1 at 10:00 ET each group has 60 latest observations and 114 entries in **Release history**. October has only its preliminary release in this archive. **Find rows** searches the table, including release dates. **Export BLS rows** downloads all matching rows across pages in the selected view with group, cutoff, units, adjustment, bulletin IDs and links. The archive does not refresh automatically.

## Optional private comparisons

Open **Use a private research file** for authorized local extracts. Loading a file clears the BLS links and export. Reopening the public comparison clears the file. No private data is sent to BLS.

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

Run `node tests/test_labor_vintages.cjs` and `python3 tests/browser_labor_vintages.py http://127.0.0.1:PORT/` against the November 17 browser_financials fixture or the December 25 archive with this UI. The optional second argument saves the [synthetic desktop capture](design/review/labor-vintages.png).

Run `node --test tests/test_labor_series.cjs` for the ten first-minute boundaries and all series comparisons. The reference digests come from a separate reading of the 60 official tables. For each bulletin, use each of the five named groups, the preliminary month and the previous month's revised observation where included in the 2026 selection. Encode each record as a compact JSON array of release day, release ID, source URL, group, table label, month, status, numeric level and numeric rate. Sort the encoded lines alphabetically, join with a single line feed between records and compute SHA-256. The ten checks cover 570 level and rate pairs. No network call is needed to run them.

Run `python3 tests/browser_labor_series.py http://127.0.0.1:PORT/` on the December 25 archive with this UI. It checks seven widths in a Tokyo browser context, keyboard and pointer selection, gaps, release boundaries, both downloads and private-mode isolation.

## Latest published series

Use Macro → Official series or View published JOLTS in the comparison reader. The public series response also supplies the monthly labor table. No private browser grant, upload or additional provider request is required. Choose a month to compare with the immediately preceding calendar month. Levels are in thousands, rates in percent and changes in rates in percentage points. Empty cells indicate gaps. Published BLS rates are never derived from counts.

The 19 December 2026 archived response contains four October levels. The expanded refresh can supply all six seasonally adjusted levels and their rates after Worker validation and publication. A single snapshot cannot establish earlier release vintages. Use **BLS release comparisons** for the dated archive or a separate authorized file for other releases.

Run tests/browser_online_labor.py against a loopback fixture, optionally supplying the public checked/series JSON receipt as a second argument. The latter exercises the actual four-level snapshot without contacting providers.
