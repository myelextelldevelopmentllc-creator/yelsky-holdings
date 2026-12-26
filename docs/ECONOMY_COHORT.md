# Annual economy comparison

Open **Macro → Global Economy Intelligence → Annual economy comparison**. The panel uses the same published World Bank World Development Indicators (WDI) snapshot as the profile, map and economic screen. No import, account or subscription is required.

## Choose economies and a year

1. Choose **Comparison year**. It initially follows **Profile year**. A later change to the profile year resets the comparison year. This panel always compares with the immediately preceding calendar year, regardless of the profile's longer comparison window.
2. Set **Universe date** to the latest WDI source update you want to include. The observation year must be complete and the date cannot exceed the report date.
3. Choose **Compare all eligible economies** to ignore the code box and include every supported economy with a record for at least one of the five indicators in either year. Blank observations still count as records. This list is sorted by code.
4. For a smaller selection, choose **Compare published indicators** with the code box empty to use the profile economies. Alternatively enter unique three-letter codes separated by spaces or commas, such as `BRA, IND, ZAF`. Use letters A–Z in either case. This preserves the order you enter and allows the entire supported directory.

WDI regional and income aggregates are excluded. The directory includes countries, territories and the World Bank code XKX. A selection does not establish sovereignty, index membership or emerging-market classification. An explicitly requested supported economy can have no matching observations. Those gaps remain visible alongside other economies. If nothing in the selection has an eligible record, the panel reports this and offers no CSV.

## Read the comparison

The [World Bank WDI collection](https://datacatalog.worldbank.org/search/dataset/0037712/world-development-indicators) is source 2. The site filters and reformats the source data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each change subtracts the previous year's value from the comparison year's value before screen rounding.

| Indicator | Annual value | Change |
| --- | --- | --- |
| [Real GDP growth](https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG) | Annual % | Percentage points |
| [Consumer price inflation](https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG) | Annual % | Percentage points |
| [Modeled unemployment](https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS) | % of labor force | Percentage points |
| [Population](https://data.worldbank.org/indicator/SP.POP.TOTL) | Persons | Persons |
| [Current account balance](https://data.worldbank.org/indicator/BN.CAB.XOKA.GD.ZS) | % of GDP | Percentage points |

**Absent** means there is no eligible record for that endpoint. **Unreported** means a record exists with a blank value. Reported zero remains zero. A change requires both values and matching update dates. Mixed updates across indicators retain the date of each input. Different endpoint editions withhold the change. Source dates identify the current revisions and do not establish when a specific observation first became public. The comparison cannot reconstruct a historical vintage.

Use **Cohort indicator** and **Pair coverage** to inspect one series, comparable pairs or gaps. The summary keeps the full selection count. **Export cohort CSV** includes only the visible rows, with the two original values, endpoint statuses, update dates, units, unrounded change, selection scope, cutoff, report date and indicator URL. Missing values stay blank. Focus the table and use arrow keys to inspect additional columns on a narrow screen.

## Public and private selections

Private investment scoring remains optional. It uses permitted local files for five other measures, one WDI update and at least three complete economies. A successful private import removes published comparisons and their CSV control. **Load world indicators** replaces the private batch and clears the code list. A rejected load preserves the last valid batch. **Clear imported data** removes the active selection.

## Verification

Run `node --test tests/test_published_cohort.cjs tests/test_country_fundamentals.cjs`. The browser scripts take a loopback URL as their first argument and block requests to other origins.

* `tests/browser_published_cohort.py` checks the profile, a custom list, date cutoffs, null values and conflicting synthetic reloads. Use `--archive` after the URL for the saved Brazil comparison.
* `tests/browser_country_fundamentals.py` checks a synthetic published batch, private scoring and replacement with public data.
* `tests/browser_eligible_cohort.py` requires the original December 25, 2026 report data, with the December 16 WDI edition. It checks the snapshot digest and reconciles all 1,080 economy and indicator pairs for 2024–2025 against the source payload at seven Chromium widths. Of 216 economies and five indicators, 921 pairs have both observations and 159 lack at least one. The script also checks filter exports, aggregate rejection, long custom selections and the prior-year gap at the start of the archive.
