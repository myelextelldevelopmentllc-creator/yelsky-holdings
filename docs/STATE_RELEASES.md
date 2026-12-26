# BEA state release comparisons

In Macro → Economy, open **State GDP, income, spending and price levels** under the national and regional accounts tools. No import is needed for this selection. An optional private aggregate stays in its own reader. The public view covers the 50 states and DC and displays a separately published US benchmark. It uses fixed BEA releases and makes no request to a data provider.

Use the measure menu to switch frequency and price basis. Search by postal code or part of a name and sort by latest value or name. The bars show latest differences from the US measure for the same period. A single scale spans the visible areas. An area filter changes the displayed sample and scale, while the US and chosen comparison figures remain fixed. The table scrolls independently and can take keyboard focus.

## What the figures mean

- Real GDP and current-dollar personal income show quarter-to-quarter changes at seasonally adjusted annual rates. For example, BEA 26-56 p. 7 gives 1.0% for US real GDP growth at a quarterly rate and 4.3% at the annual rate shown here. The national third estimate and first state release are distinct stages.
- Real personal consumption expenditures (PCE) and real personal income show annual growth in aggregate totals. BEA deflates local current dollars using regional price parities and the national PCE price index. No per-capita, disposable-income, median or saving-rate calculation is inferred. Rates are already adjusted. Applying a second price correction would distort them.
- All-items regional price parity (RPP) includes goods and services, including housing rents. The US price level is 100 each year. A gap of +11.3 means a price level 11.3 index points above the US. A same-year price comparison uses 100 × (area RPP / reference RPP − 1), rounded to one decimal from the printed tenths. This spatial index cannot measure local inflation. The reader does not estimate international purchasing-power parity.
- Percentage gaps for growth are percentage points between the two published rates. Do not compound the first-release columns across revisions or infer a national figure by averaging state rates.

## Dates and sources

Set a date and Eastern time to replay what was available by that minute. The publication minute is inclusive. A report dated with only a day has an upper boundary of midnight starting that day. The latest shortcut uses 23:59 the previous day. The browser excludes nonexistent spring-transition wall times. A build omits each added edition, including the source link and revision window, through the publication day. In older reports without the new packet only the original three quarterly issues are available.

| Release | Eastern time | Observation | Evidence |
| --- | --- | --- | --- |
| [BEA 26-10](https://www.bea.gov/sites/default/files/2026-02/rpp0226.pdf) | 2026-02-19 08:30 EST | 2024 | Real PCE p. 1, real income p. 2, all-items RPP p. 3, revisions and coverage p. 4 |
| [BEA 26-19](https://www.bea.gov/sites/default/files/2026-04/gdp4q25-3rd.pdf) | 2026-04-09 08:30 EDT | 2025 Q4 | State GDP p. 4, personal income p. 5. The actual release followed a rescheduling. |
| [BEA 26-30](https://www.bea.gov/sites/default/files/2026-06/gdp1q26-3rd.pdf) | 2026-06-25 08:30 EDT | 2026 Q1 | State GDP p. 4, personal income p. 5, revision of 2025 quarterly incomes p. 7 |
| [BEA 26-42](https://www.bea.gov/sites/default/files/2026-09/gdp2q26-3rd.pdf) | 2026-09-30 08:30 EDT | 2026 Q2 | State GDP p. 4, personal income p. 5, revised US 2026 Q1 real growth p. 8 |
| [BEA 26-54](https://www.bea.gov/sites/default/files/2026-12/rpp1226.pdf) | 2026-12-10 08:30 EST | 2025 | Real PCE p. 1, real income p. 2, all-items RPP p. 3, revisions p. 4 |
| [BEA 26-56](https://www.bea.gov/sites/default/files/2026-12/gdp3q26-3rd.pdf) | 2026-12-23 08:30 EST | 2026 Q3 | State GDP p. 4, personal income p. 5, revision of 2026 Q1 and Q2 income p. 7 |

The February issue revised real PCE and real personal income for 2008–2023. The December issue revised real PCE for 2021–2024 and real personal income for 2009–2024. The reader retains the original 2024 figures. It reports BEA's revision windows without substituting values from a later table or suggesting that every printed tenth changed. The September issue does quantify a US real GDP revision for 2026 Q1 from 2.1% to 2.5%. The original June rate remains in that column.

BEA 26-10 p. 4 discontinued real PCE and real personal income for metropolitan statistical areas and metropolitan and nonmetropolitan portions. State series continue, as do regional price parities by state and local area. The reader contains no metro estimates.

The CSV includes all eligible periods for each selected state or DC. The US figure appears alongside each state. RPP exports also include the selected reference index and ratio difference in each of the two years when eligible. A silent form change refreshes the view and suppresses the stale download.

## Independent numerical checks

The packet contains only the published BEA figures for 2024, 2025 and 2026 Q3, 416 numeric cells including the US. Values use the original release precision. For verification on 2026-12-26, the following BEA observations were checked through FRED, Federal Reserve Bank of St. Louis. No FRED records or requests are embedded in the application. These rolling reference pages can change at the next release.

- For 2025, dividing annual real income levels in [Real personal income by state](https://fred.stlouisfed.org/release/tables?eid=232940&rid=403) and subtracting one reproduces all 51 state and DC rates after scaling to percent and rounding to one decimal. DC's 60,371.5 divided by 58,896.0 gives +2.5%. All 51 all-items [regional price parities](https://fred.stlouisfed.org/release/tables?eid=233639&rid=403) agree at the printed precision.
- For each state and DC, compare [current-dollar PCE](https://fred.stlouisfed.org/release/tables?eid=216084&rid=391) for 2025 and 2024 after dividing each by the [corresponding regional deflator](https://fred.stlouisfed.org/release/tables?eid=232504&rid=403). These ratios reproduce all 51 published annual growth rates.
- For Q3 use the same edition's Q3 and Q2 seasonally adjusted levels, 100 × ((Q3 / Q2)⁴ − 1). All 102 state and DC rates agree. The cross-check used US BEA real GDP, all-industry total ([ALRQGSP](https://fred.stlouisfed.org/series/ALRQGSP), substituting each postal code) and US BEA / Federal Reserve Bank of St. Louis total personal income ([ALOTOT](https://fred.stlouisfed.org/series/ALOTOT), with [NCOTOTL](https://fred.stlouisfed.org/series/NCOTOTL) for North Carolina). Revised Q2 levels served only as denominators inside this check.
- For the original 2024 issue, pre-December snapshots of the annual real income and regional deflator tables support all 51 income rates and one common national price factor consistent with all 51 printed RPPs. Comparing nominal growth in [BEA 25-42 p. 4](https://www.bea.gov/sites/default/files/2025-09/stgdppipce2q25.pdf#page=4) with the deflator changes gives rounding bounds that include all 51 real PCE rates. The nominal changes are rounded, so these bounds cannot uniquely recover every real rate. Retain BEA 26-10 as the original source.

The browser and package tests cover YEL-MACRO-067, YEL-MACRO-057, YEL-MACRO-004, YEL-MACRO-055, YEL-MACRO-036, YEL-CORE-008 and YEL-CORE-012 for these selected published measures. They establish neither continuous coverage nor the full scope of each feature.
