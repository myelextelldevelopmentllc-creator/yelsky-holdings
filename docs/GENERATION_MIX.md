# Power mix and nameplate capacity

YEL-ATLAS-047 Power mix requires a fuels list including Imports. Supply region, UTC start to minute precision, minutes, fuel, meanMW, factor in g CO₂e/kWh or null and factorBasis. MWh multiplies power by duration in hours. Missing fuels withhold shares and intensity. Missing factors on positive generation withhold intensity. The gross supply convention includes imports.

YEL-ATLAS-046 and YEL-ATLAS-070 Capacity compares Wind or Solar installed gw by date with supplied factorPct, weatherModel, resolutionKm, hours and observedMWh or null. Use GW. Scenario potential multiplies nameplate MW by hours and the assumed factor. Published weather-to-power calibration remains open.

## Input

Under Macro open Leading indicators and activity. Use a local JSON file with permitted true, source (mode below), product, edition, method, unit and rows. Each row requires a stable id, region, release date, vintage (first known date) and citation. Use YYYY-MM-DD dates. Use one consistent edition and unit. The latest eligible release per ID wins, then the latest vintage, including the selected day. Use distinct IDs for separate observations. The filter searches calculated results. The reader is limited to 5 MB and 20,000 rows. No imagery or external API requests. All listed features are partial. Review product terms, coverage, assumptions and method independently.

## Reproduce

Run `node tests/test_generation_mix.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_generation_mix.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/generation-mix.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
