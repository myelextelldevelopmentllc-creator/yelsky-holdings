# Graphite provider connections

## December 19 release

The [registered configuration check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50449325757) reported 47 configured settings across 62 names from the credential registry and workflows. The integration lacked permission to enumerate the repository secret list. Unregistered names are outside this count. Do not export the secrets context.

* Two settings identify and authenticate the Cloudflare deployment.
* Forty-three settings supply the SEC contact and 38 service checks in total. Five services use two settings each.
* Two maritime credentials are excluded. [AISStream](https://www.aisstream.io/documentation/) announces shutdown on December 31, 2026. [Global Fishing Watch](https://globalfishingwatch.org/faqs/can-i-use-global-fishing-watch-apis-for-commercial-purposes/) restricts commercial use. No permission for this use is on record. The Atlas tools use separate providers.

The [first public refresh](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50450314260) verified seven posted series and anonymous denial of the diagnostics. The [OpenFIGI release](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50450761511) exercised the Worker handler with a real ticker before deployment and verified denial for an unauthorized quote request after deployment. The test did not enroll a new owner device.

### Expanded labor and housing coverage

The [expanded refresh](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50451301464) on 4fcb75d matched all 16 published series. The first [staging verification](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50451322938) displayed all 16 on desktop and mobile. Nine BLS series cover CPI, PPI, unemployment, nonfarm payrolls, private hourly earnings, job openings, hires, quits and layoffs. Five Census series cover population, income, housing units, owner-occupied home values and gross rent. BEA supplies real GDP growth and NASA supplies the event count. Residential electricity remains unavailable.

The first expanded BLS request failed as a group. #215 removes unused catalog metadata, isolates unavailable supplemental series and blocks publication if the three core labor and consumer-price measures disappear. The previous successful report stays in place when publication is blocked. The live EIA request received an HTTP 403 gateway page. WTO returned HTTP 500. The other 36 provider operations passed their specific checks.

## What the checks measure

| Result in the first public refresh | Specific scope |
| --- | --- |
| Four published sources | BLS labor and inflation, BEA national accounts, Census ACS, NASA DONKI. Only allowlisted numeric series and dates are published. |
| Eighteen samples | SEC, DART, UN Comtrade, Companies House, FINRA, FRED, Finnhub, FMP, Massive, Alpaca, Alpha Vantage, OpenAlex, Copernicus Data Space, USGS, Ember, EPO, OpenFIGI and SAM.gov. These can include historical samples. |
| Fourteen metadata or connection checks | NOAA, Earthdata, FIRMS, EDINET, Companies House stream, Twelve Data, OpenAI, USITC, Climate Data Store, CourtListener, GridStatus, CoinMarketCap, CoinGecko and Tiingo. No inference run, stream archive, market-data publication or trading operation. |
| Two unresolved responses | EIA returned HTTP 403, including from the [keyless manifest](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50449702760). WTO returned HTTP 500 for both a data sample and a metadata check. Check service availability and account scope before deciding whether to rotate credentials. |

A successful check applies to a single bounded operation. Optional-key endpoints can return public content without authenticating the key. Successful samples grant no additional distribution, persistence or AI rights. Only the owner device can retrieve the connection table from the deployed service. See the [user guide](AI_USER_GUIDE.md) for access and navigation.

## Ongoing operation

The [refresh workflow](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/workflows/source-refresh.yml) runs daily at 12:47 UTC and allows an owner dispatch on main. The recovery option performs a partial check with publishing disabled. Only the publishing step has Cloudflare access. A full publication verifies returned figures against the generated report, checks the UTC timestamp and tests unauthenticated denial. A failed provider has no invented or zero-filled observations. The interface marks reports older than 36 hours overdue.

Keep the quote and identifier lookups separate from historical scans. Those requests use a single owner grant. Only send the selected US ticker on an explicit lookup. The [OpenFIGI mapping API](https://www.openfigi.com/api/documentation) can return several candidates. Verify the security and venue before using an identifier. A ticker lookup cannot establish continuity through an acquisition or a symbol change.

The SEC financial build has its own schedule and rollback path. The browser runs at both phone and desktop width. The [diagnostic workflow](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/workflows/verify-sources.yml) checks the live Macro panel separately from third-party transportation rendering.

## Energy, trade, corporate and vessel release

* [Direct agency checks](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50453325823) repeated the EIA 403 and WTO 500 from Cloudflare using fixed destinations. WTO returned 500 with either subscription format. The EIA public downloads also returned 403 on the runner. Neither result identifies a bad key. Keep the direct checks in the daily report. The manual agency workflow uses a separate, short-lived job binding and clears it after use.
* [Daily indicators](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50454101726) verified 26 automated series and denied unauthenticated diagnostics. FRED now supplies three EIA commodity assessments, four Treasury tenors, the federal funds rate and M2. BLS added city-average electricity. Direct EIA power remains separate. Refresh the dated reference in research/indicators.js and its fixture against the Residential column of [Table 5.3](https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03) when the next release appears on or after December 23. Exclude it from the automated count.
* [Trade and country coverage](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50454042755) obtained all ten WDI series, using official single-indicator archives for failed JSON downloads. [WTO exports](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/TX.VAL.MRCH.CD.WT) and [imports](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/TM.VAL.MRCH.CD.WT) are distributed through the World Bank under CC BY 4.0. The SEC candidate build also refreshes this independent snapshot. The Macro UI shows the update date and missing coverage.
* [Companies House activation](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50454912278) used the existing key in three isolated handler requests and verified anonymous denial on the deployed service. The register mode of quote-device.yml preserves owner approval. Only the owner can query from Graphite. The API omits addresses, officers and charge holders. The stream check remains separate.
* [Marine verification](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50454901753) passed the Singapore and MMSI widget handoffs. [Live service observations](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50454704667) matched voyage metadata to 571 of 575 recent vessel positions. Aircraft checks failed with HTTP 429 on that run. Respect the [provider's limits](https://www.adsb.lol/docs/open-data/api). Keep a distinction between a rendered map, a reported position and a historical track. No AISStream credential, private receiver feed or Global Fishing Watch data is used.
