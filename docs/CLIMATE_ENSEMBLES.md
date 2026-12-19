# Forecast and scenario distributions

YEL-ATLAS-066 and YEL-EXPOSURE-033 use Climate ensemble. State skillMetric. Rows need model, scenario, kind (Forecast, Hindcast or Scenario), issued, valid, member, skill or null, calibration and value. Quantiles linearly interpolate sorted equal-weight members. Singletons have no distribution. Skill is supplied, pending independent hindcast validation.

YEL-EXPOSURE-030 Energy sensitivity requires MWh, temperatureChange in °C and priceChangePct. Supply issuer, filing, disclosed date, observation date in date, energy, tariff per MWh, currency and assumed perDegree sensitivity in MWh/°C. Compare linear scenario cost to the original disclosed regional cost. Inputs are edited in the local file. No facility-loss or causal interpretation.

## Input

Under Macro open Leading indicators and activity. Use a local JSON file with permitted true, source (mode below), product, edition, method, unit and rows. Each row requires a stable id, region, release date, vintage (first known date) and citation. Use YYYY-MM-DD dates. Use one consistent edition and unit. The latest eligible release per ID wins, then the latest vintage, including the selected day. Use distinct IDs for separate observations. The filter searches calculated results. The reader is limited to 5 MB and 20,000 rows. No imagery or external API requests. All listed features are partial. Review product terms, coverage, assumptions and method independently.

## Reproduce

Run `node tests/test_climate_ensembles.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_climate_ensembles.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/climate-ensembles.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
