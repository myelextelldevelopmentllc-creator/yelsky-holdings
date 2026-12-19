# Regional releases in Atlas

Under **Regional releases**, select Central Park daily climate or open an authorized local JSON object. Use **Through** to change the knowledge cutoff. No requests, map changes, licensing decisions or public distribution are performed. Each file needs mode, source, unit, basis and 1–20,000 rows within 5 MB. Each row needs published, known and citation. Dates use YYYY-MM-DD. Use null for missing values. Prefer the most recent eligible publication per cell, then the most recent knowledge date. Resolve same-day ties before loading. Search narrows display only. Calculations use the entire eligible sample.

## Services and procedures

* **Services** (YEL-MACRO-063). Provide EBOPS edition and a list of supported classes. Each row needs reporter, partner (ISO3 or World), flow (Imports or Exports), class code, four-digit year string and value. Only consecutive annual observations of the same reporter, partner, flow and code are compared. The change is in source units.
* **Facilitation** (YEL-MACRO-069). Use reporter, article, measure, updated, implementation, singleWindow and enquiry. Keep only public procedural descriptions. Reported implementation and days between updates do not measure clearance time.

## Export complexity

YEL-MACRO-064. Provide a single period (annual string), edition, reporters (ISO3) and products. Each row needs reporter, product, year, edition and exports. Use annual exports in a single currency on the same classification and flow basis. Avoid parent and child codes in one basket. Supply the full intended matrix including true zeros. Missing or withheld cells suppress all indicators.

Divide each product's share of the reporter's exports by the corresponding product share of the cohort's exports. A zero denominator leaves revealed comparative advantage (RCA) undefined. Diversity counts products with RCA at least one. Ubiquity counts qualifying reporters per product. Mean ubiquity is the average of those counts over products meeting the threshold for the reporter, the first reflection step. These depend on the supplied cohort. They do not establish a world ranking or a spectral economic complexity index.

## Central Park daily climate

The [NWS New York station history](https://www.weather.gov/okx/centralparkhistorical) provides station context. The displayed values are a fixed selection from NOAA's CLINYC morning climate reports, issued under CDUS41 KOKX. The last six digits of each bulletin reference identify day of month, hour and minute in UTC. The reports cover November 1–3 and December 1, 4, 8, 11–13 of 2026. Only completed days are used. Each becomes available on the following publication date at day precision.

High, low and average temperatures use their own reported 1991–2020 normals in degrees Fahrenheit. Missing dates stay missing. Accepted indicates a reported numeric observation in this selection. It provides no independent station quality or relocation review. Sample maxima describe the displayed series. No return periods, forecasts, grid conversion or live feed are supplied.

## Climate

YEL-ATLAS-060. Use one Station or Grid per file. Declare kind, location, variable, level, history (including moves or grid changes), reference (normal period) and inclusive start and end. Supply date, value, normal, quality (Accepted, Flagged or Missing) and revision for daily observations. The denominator covers calendar days through the earlier of end and cutoff. Only accepted measurements enter normal differences and sample maxima. Use a consistent station, measurement and reference basis. Station relocation, gridded comparability, annual extremes and return-period uncertainty still need external evidence.

## Electricity

YEL-ATLAS-071. Use one market, location, unit (ISO currency/MWh), basis and resolution in minutes (5, 10, 15, 30 or 60). Supply start and exclusive end as YYYY-MM-DDTHH:mmZ. Supply up to 10,000 completed intervals and the corresponding rows with at (UTC interval start), product (Day ahead, Real time or Intraday), settlement version, price, energy, congestion and loss. Keep regional market definitions separate. Resolve daylight-saving ambiguity at the source before translating to UTC.

Real-time minus day-ahead needs two eligible prices in the same interval. Residual subtracts the three supplied components from price. Negative-price frequency uses observed prices only. The displayed sample standard deviation in price units uses n minus one and requires complete coverage with at least two intervals. No annualization, executable prices or implied data rights. Supply only authorized historical extracts for internal review. Transfer and display terms require review for each market.

[Chromium fixture](design/review/global-releases.png) · `node tests/test_global_releases.cjs` · `python3 tests/browser_global_releases.py http://127.0.0.1:8765/`. Provider adapters, edition validation, field rights, real coverage and independent verification remain open.
