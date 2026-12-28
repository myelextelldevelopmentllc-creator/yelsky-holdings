# Macro coverage and release history

Open **MACRO · Economy → Macro release history** in the Cloudflare report. Select a source, then an indicator. To see the US real GDP revision, set **Period through** to 2026-03-31. Move **Published by** from 2026-09-29 to 2026-09-30. The June estimate of 2.1% changes to 2.5%. Expand **2 editions** to inspect the prior value and its citation. The change is 0.4 percentage points.

The [74-row audit](MACRO_COVERAGE.csv) maps YEL-MACRO-001 through 074 to baseline evidence, geography, timing, measures and limitations. This change covers country and series coverage (001, 002), output, prices and employment (004–006), decisions, rates and curves (007–009), fiscal measures (010–011), reference FX (013), publication dates and vintages (035–036). It grants no production approval. The audit uses application baseline `7ef071d67aa97459281080a337f318a3f8e96c2a` and [the Dec 26 runbook](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/60b965689bcca4e7a1c3ba1274da9af578949898/docs/release/DEC26_RUNBOOK.md).

## Reading the three sources

- **Official releases** reconstructs what the listed publishers reported by the selected day. The archive contains selected editions. A missing earlier edition leaves the first release date unknown. It cannot establish when a user or YELSKY first knew a value. BEA and policy evidence follow the existing strict pre-report-day rules. H.10, ECB and BLS use inclusive publication days. No intraday inference.
- **US indicator check** uses the latest eligible display rows from the existing public indicator request, independently of the SEC date. The check must fall on or before the selected UTC day. It gives a bound on when the service saw the values. Publication dates and revisions are unavailable from this response. A failed refresh clears the previous result. The view makes no additional requests.
- **Private release history** requires explicit permission and an aggregate JSON file. It stays in tab memory. Changing source, replacing a file or withdrawing permission clears the current import. The user supplies actual publication and first-known days. The app checks structure and chronology. It cannot authenticate a file, verify rights or prove that dates are accurate. A source update or API check alone is insufficient.

The three day controls are inclusive. **Period through** limits the observation end or meeting date. **Published by** limits the publication of each edition. **Known by** limits the local receipt of each private edition. For each geography, series and period the newest eligible publication wins, even if it withdraws a value. The revision compares it to the immediately preceding eligible edition. Blank values remain missing and duplicates on the same publication day are rejected. Effective dates appear separately for policy decisions when supplied.

Lag measures calendar days from period end to that edition. Age measures days from period end to **Period through**. A stale flag highlights observations older than 7 days for daily readings, 75 monthly, 150 quarterly, 730 annual or 90 for policy decisions. These display thresholds are review aids. Historical rows remain visible. No interpolation, forecast, forward fill, automated trade or backtest input is produced.

## What the snapshots actually contain

The three successful scheduled runs below used main `1404e8518814e44c7eace4f42d16ac24e991f2b6`. ZIP digests matched GitHub metadata before the local replay. No new jobs were dispatched.

| Run | Artifact | SHA-256 |
|---|---|---|
| [Dec 26 site](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51970554856) | 17920978998 | `6334f334ae799ee2141cc927f2194c3e902e012301dcc47ce668eca7c8e238c1` |
| [Dec 26 check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/51985263498) | 17926951282 | `5a208ebc36c9bc57f846bf6d9f7098cd65e1417c55d71ca9087ebaae487522da` |
| [Dec 27 check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/52150734128) | 17992926002 | `09b60cc464cb2dd7c127b1c5dfebbbd5165f70e1d507d10ac521a860a4953b85` |

### Annual country coverage

World Bank, World Development Indicators, source 2, updated 2026-12-16. The site file `world-indicators.json` has SHA-256 `19bd55b710b1e9d08c997ddaaceb44bd675932e69ac7dc90ca45c0fb73871a83`. The reader recognizes 250 country and territory keys including XKX. The snapshot has records for 216, with 50 non-directory codes excluded and 34 directory keys absent. Economy codes do not imply sovereignty or historical border continuity.

**111 of 216** have all ten series in all ten years. Within that 216-economy grid there are 19,719 numeric values, 1,881 explicit nulls and zero absent cells. The sequence of complete economies for 2016 through 2025 is 150, 147, 148, 149, 149, 147, 145, 142, 138 and 113. The numbers count reporting coverage in one revised edition.

| WDI series | Basis | Reported / 2,160 | 2025 / 216 |
|---|---|---:|---:|
| TX.VAL.MRCH.CD.WT | Merchandise exports, WTO via WDI, current USD | 2,054 | 205 |
| TM.VAL.MRCH.CD.WT | Merchandise imports, same basis | 2,053 | 205 |
| NY.GDP.MKTP.CD | Nominal GDP, current USD | 2,067 | 198 |
| NY.GDP.MKTP.KD.ZG | Real GDP growth, annual % | 2,064 | 198 |
| NY.GDP.PCAP.CD | Nominal GDP per person, current USD | 2,067 | 198 |
| FP.CPI.TOTL.ZG | Consumer inflation, annual % | 1,801 | 169 |
| SL.UEM.TOTL.ZS | Modeled ILO unemployment, % of labor force | 1,846 | 181 |
| SP.POP.TOTL | Population, people | 2,160 | 216 |
| NE.TRD.GNFS.ZS | Goods and services trade, % of GDP | 1,799 | 162 |
| BN.CAB.XOKA.GD.ZS | Current account, % of GDP | 1,808 | 157 |

The [five extra country measures](COUNTRY_FUNDAMENTALS.md) remain private imports. No observed global debt or fiscal coverage is attributed to the public file. A current-account balance cannot substitute for a government budget balance. Modeled unemployment, hires, payroll employment and labor force participation measure different things.

### US service coverage

Both receipts (Dec 26 at 17:51:02 UTC and Dec 27 at 18:14:58 UTC) carry 174 points across 34 of 35 expected keys. The missing key is direct EIA residential power. The separately published table is outside this count. On Dec 27 the ten-series view could use the four BLS price and employment series, BEA GDP and five interest rates. The audit enumerates every public key, native series identifier and covered period, including omissions.

| Source | Observed window and limits of interpretation |
|---|---|
| BLS | CPI-U, commodity PPI, payroll level, unemployment, private hourly earnings and city electricity from June–November 2026. Twelve JOLTS levels and rates from May–October 2026. Six monthly points cannot establish twelve-month inflation. |
| BEA | Six quarters from 2025 Q2 to 2026 Q3, NIPA T10101 line 1. Annualized quarter-over-quarter growth differs from WDI annual growth. |
| Census | Five national 2020–2024 ACS estimates published [2026-01-29](https://www.census.gov/programs-surveys/acs/news/data-releases/2024/release.html). The end year alone cannot establish availability. |
| FRED-backed diagnostics | Three EIA spot measures and four Treasury constant maturities on Dec 15–18 and 21–22. Effective federal funds on Dec 17–22. M2 June–November. The 10Y minus 2Y slope in basis points requires both observations on the same date and in the same service receipt. |
| NASA DONKI | One rolling seven-day CME count ending Dec 26. Excluded from economic measures. |

## Source boundaries and costs

- [BEA reuse](https://www.bea.gov/help/faq/147) and [BLS reuse](https://www.bls.gov/opub/copyright-information.htm) cover original agency facts subject to third-party exceptions. Credit the agencies. The replay uses [BEA national benchmarks](STATE_RELEASES.md) and [the annual revision on page 8](https://www.bea.gov/sites/default/files/2026-09/gdp2q26-3rd.pdf#page=8), [BLS hires](LABOR_VINTAGES.md) and [BLS CPI Table 1](https://www.bls.gov/news.release/archives/cpi_01132026.htm). The two CPI levels belong to that single edition.
- The [FX archive](FX_PUBLICATIONS.md) contains 14 Federal Reserve H.10 editions with 1,541 printed rates and 69 holiday blanks plus 29 ECB rates from one edition. Original directions use Core keys such as `H10:USD_per_EUR`. Keep [Board attribution](https://www.federalreserve.gov/disclaimer.htm) and [ECB terms](https://www.ecb.europa.eu/services/disclaimer/html/index.en.html) separate. The 24 policy announcements cover the Fed, ECB and Bank of England in 2025. Reference fixings, target ranges and overnight effective rates are distinct. No real-time quote entitlement.
- The [WDI review](blueprint/WDI_SNAPSHOT_RIGHTS_AUDIT.md) documents CC BY 4.0 for the GDP growth series and [dataset exceptions](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets). Credit World Bank, WDI and applicable upstream sources. Check each proposed series and use. No new redistribution, archival or model-training right follows from public availability.
- The [FRED persistence restriction](blueprint/FRED_PERSISTENCE_RIGHTS_GATE.md) remains in place. Existing `/series` diagnostics and the blocked historical cache are separate paths. No FRED API ingestion, persistence, archive or export was added. The private rates reader expects original Board evidence. IMF, BIS, direct OECD feeds and ALFRED remain unverified under the [source registry](blueprint/DATA_SOURCE_REGISTRY.csv). Private OECD CLI analysis gives no evidence of endpoint access.
- [Documented BLS and Census limits](blueprint/FREE_API_BATCH_1_CAPABILITY_AUDIT.md) include 500 registered BLS requests/day, 50 requests/10 seconds, 50 series/query and 20 years/query. Census allows 50 variables per query, with registered daily headroom unknown. [BEA defaults](blueprint/BEA_CAPABILITY_AUDIT.md) are 100 requests, 100 MB and 30 errors per minute. These historical ceilings do not establish current account headroom. The existing service caps a packet at 4,800 bytes and six readings per series. Current WDI, FRED, Cloudflare and hosted compute allowances were unverified. GitHub billing returned 403. A one-record keyless WDI fiscal check hit a Cloud tunnel 403 before reaching World Bank. No provider key was used or quota increased.

## Private release format

Upload an array of up to 10,000 flat rows and 2,000,000 bytes. Each row has exactly the nine fields shown. Supply plain numeric values with up to eight decimal places or null. Preserve original units and dates. This synthetic formatting example supplies no actual fiscal evidence.

```json
[{"code":"CAN","series":"GC.BAL.CASH.GD.ZS","period":"2023","value":-1.25,"unit":"% GDP","adjustment":"Annual","published":"2024-08-16","known":"2024-08-17","citation":"https://data.worldbank.org/indicator/GC.BAL.CASH.GD.ZS"}]
```

| Source and keys | Period | Unit and adjustment | Citation |
|---|---|---|---|
| WDI GC.DOD.TOTL.GD.ZS and GC.BAL.CASH.GD.ZS | YYYY | % GDP, Annual | Exact World Bank indicator URL as above |
| WDI NY.GDP.MKTP.KD.ZG, FP.CPI.TOTL.ZG, SL.UEM.TOTL.ZS | YYYY | %, Annual | Exact indicator URL |
| BLS CUUR0000SA0 and WPU00000000 | YYYY-MM | 1982-84=100 and 1982=100 respectively, NSA | BLS archive cpi or ppi release for the publication day |
| BLS CES0000000001 and LNS14000000 | YYYY-MM | thousand jobs and % respectively, SA | BLS archive empsit release for the publication day |
| BEA bea:nipa:real_gdp:qoq_saar | YYYY-Q1 to YYYY-Q4 | %, SAAR | BEA GDP news release or dated GDP PDF |
| Board H.15 with DGS3MO, DGS2, DGS10, DGS30 or DFF aliases | YYYY-MM-DD | %, NSA, whole basis points | https://www.federalreserve.gov/releases/h15/ or dated subdirectory |

Use USA for the US series. WDI requires an economy present in the existing Global Economy selector. WDI year-over-year series are published rates. BLS index changes use 100 × (current ÷ exact same month one year earlier − 1) with both editions independently eligible. Missing bases stay blank. Use the source links to verify original releases before relying on the data.

## Reproduction

Run from the repository root. Use an authorized WDI site snapshot and only the two-field public projection (`checked`, `series`) for the optional receipt. Keep source files and diagnostic payloads out of Git. The CLI reports geography, counts, hashes and missingness without printing provider values. Its ten complete years end immediately before the supplied report year. The 90-day edition warning matches the WDI recovery window.

```sh
python3 -m scripts.audit_macro_coverage world-indicators.json --as-of 2026-12-27 --series public-series.json --detail
python3 -m unittest tests.test_macro_coverage tests.test_world_indicators scripts.audits.test_country_edition scripts.audits.test_public_series_integrity
node --test tests/test_macro_replay.cjs
python3 tests/browser_macro_replay.py
python3 -m research.registry_validation
python3 scripts/check_javascript.py
python3 -m unittest discover -s tests -v
```

The loopback test uses synthetic issuer and service inputs and the packaged publisher evidence. It exercises widths of 320, 390, 1280, 1440, 1920, 2560 and 3440 pixels. Live delivery, quota headroom, independent acceptance and any production change require separate evidence.
