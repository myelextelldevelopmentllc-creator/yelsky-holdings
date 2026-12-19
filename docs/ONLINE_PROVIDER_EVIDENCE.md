# Provider connections and public labor data

YEL-UI-027 and YEL-MACRO-066 · December 19, 2026 · Developer evidence

## Scope

The operator's API reference contains 47 names. The [configuration check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50449325757) reported 47 configured settings across 62 names. The two sets overlap in 37 names. Of those, 35 supply checks. AISStream remains excluded for retirement and Global Fishing Watch for rights review. Eight further settings supply the same checks. Two other settings support deployment. The SEC contact is an identification header. Names alone prove neither access nor publication rights.

The [full run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50456176643) at 06:47:24 UTC produced 26 automated series from five services. Seventeen returned samples, fourteen metadata or connection results, and two HTTP errors. The [seven-service recovery run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466145632) repeated the corresponding outcomes without publishing. The [production check](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466639522) verified the series and 21,600 WDI observations. Fresh direct requests from the implementation environment failed at the network tunnel. This inventory is dated. No new owner diagnostic, inference, stream, agreement, publication or live request using stored credentials was initiated.

| Service | Full check | Recovery | Website delivery in this scope |
|---|---|---|---|
| Alpaca | Bounded sample | — | No public feed from this check |
| Alpha | Bounded sample | — | No public feed from this check |
| BEA | Published series | — | Macro · GDP |
| BLS | Published series | Published series | Macro · Jobs, prices, wages and electricity |
| CDS | Metadata or connectivity | — | No public feed from this check |
| CDSE | Bounded sample | — | No public feed from this check |
| Census | Published series | Published series | Macro · population, income and housing |
| cg | Metadata or connectivity | — | No public feed from this check |
| cmc | Metadata or connectivity | — | No public feed from this check |
| Comtrade | Bounded sample | — | No public feed from this check |
| CourtListener | Metadata or connectivity | — | No public feed from this check |
| DART | Bounded sample | — | No public feed from this check |
| DONKI | Published series | — | Macro · solar events |
| Earthdata | Metadata or connectivity | — | No public feed from this check |
| EDINET | Metadata or connectivity | — | No public feed from this check |
| EIA | HTTP 403 | HTTP 403 | FRED energy prices and separately dated EIA Table 5.3 |
| Ember | Bounded sample | — | No public feed from this check |
| EPO | Bounded sample | Bounded sample | No public feed from this check |
| Finnhub | Bounded sample | — | Private quote lookup with an existing grant |
| FINRA | Bounded sample | — | No public feed from this check |
| FIRMS | Metadata or connectivity | — | No public feed from this check |
| FMP | Bounded sample | — | No public feed from this check |
| FRED | Published series | — | Macro · energy, interest rates and money |
| GridStatus | Metadata or connectivity | — | No public feed from this check |
| Massive | Bounded sample | — | No public quote redistribution |
| NOAA | Metadata or connectivity | — | No public feed from this check |
| OpenAI | Metadata or connectivity | — | No inference |
| OpenAlex | Bounded sample | — | No public feed from this check |
| OpenFIGI | Bounded sample | — | Private instrument lookup with an existing grant |
| sam | Bounded sample | — | No public feed from this check |
| SEC | Bounded sample | — | Published financials use a separate EDGAR build |
| tiingo | Metadata or connectivity | Metadata or connectivity | No public feed from this check |
| Twelve | Metadata or connectivity | — | No public feed from this check |
| UK | Bounded sample | — | Companies House lookup and public register links |
| UKstream | Metadata or connectivity | Metadata or connectivity | No public stream |
| USGS | Bounded sample | — | No public feed from this check |
| USITC | Metadata or connectivity | — | No public feed from this check |
| WTO | HTTP 500 | HTTP 500 | World Bank merchandise trade |

The connection test reads 43 references for 38 service checks. It checks that the existing source-refresh workflow maps each reference to its intended name. Credential values, raw provider payloads and owner diagnostic responses stay out of the website. A sample may be historical. A metadata response gives no evidence of a working data subscription.

## Job openings and turnover

The [BLS v2 endpoint](https://www.bls.gov/developers/api_signature_v2.htm) receives one 18-series request, including 12 [JOLTS](https://www.bls.gov/jlt/) national, seasonally adjusted series. Existing observations cover openings, hires, quits and layoffs. New observations add total and other separations plus all six published rates. Do not infer a rate, calculate a residual for missing categories or equate a snapshot with a revision history.

| Total nonfarm | Level in thousands | Rate in percent |
|---|---|---|
| Job openings | [JTS000000000000000JOL](https://data.bls.gov/timeseries/JTS000000000000000JOL) | [JTS000000000000000JOR](https://data.bls.gov/timeseries/JTS000000000000000JOR) |
| Hires | [JTS000000000000000HIL](https://data.bls.gov/timeseries/JTS000000000000000HIL) | [JTS000000000000000HIR](https://data.bls.gov/timeseries/JTS000000000000000HIR) |
| Total separations | [JTS000000000000000TSL](https://data.bls.gov/timeseries/JTS000000000000000TSL) | [JTS000000000000000TSR](https://data.bls.gov/timeseries/JTS000000000000000TSR) |
| Quits | [JTS000000000000000QUL](https://data.bls.gov/timeseries/JTS000000000000000QUL) | [JTS000000000000000QUR](https://data.bls.gov/timeseries/JTS000000000000000QUR) |
| Layoffs and discharges | [JTS000000000000000LDL](https://data.bls.gov/timeseries/JTS000000000000000LDL) | [JTS000000000000000LDR](https://data.bls.gov/timeseries/JTS000000000000000LDR) |
| Other separations | [JTS000000000000000OSL](https://data.bls.gov/timeseries/JTS000000000000000OSL) | [JTS000000000000000OSR](https://data.bls.gov/timeseries/JTS000000000000000OSR) |

The existing report limit is 4,800 characters. Under pressure, only the new series lose older months. If the latest values cannot fit, publishing stops. The Worker allowlist accepts only nonnegative, strictly ordered completed months for JOLTS. No changes to public origins, secrets, cache, authentication or scheduling.

## Verification and owner decisions

Run `python3 -m unittest scripts.audits.test_online_labor scripts.audits.test_source_refresh`, `node tests/test_online_labor.mjs` and `node tests/test_owner_quotes.mjs`. The case with a full 18-series BLS response uses synthetic inputs. The recorded artifact verifies the original four JOLTS levels. The eight new fields still require an authorized live refresh.

Keep the Worker allowlist in place before publishing an expanded snapshot. The current upload verifier compares the complete returned series object. The existing owner and independent QA gates apply to the Worker, the refresh code and the site. The frontend can consume the earlier public snapshot while the added series are absent.
