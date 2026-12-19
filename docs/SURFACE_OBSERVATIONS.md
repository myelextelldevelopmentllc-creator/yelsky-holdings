# Surface observations and regional events

Surface observations need kind, date, variable, basis, resolutionM, uncertainty (or null), coveragePct, quality (Accepted, Flagged or Missing) and value (null when Missing). Only accepted observations with positive coverage support change. Comparisons use the previous supplied record within region, variable, method, scale, season and mask.

| ID | Kind | Variable and additional requirements |
|---|---|---|
| YEL-ATLAS-039 | Weather | Temperature °C, Precipitation mm or Wind m/s |
| YEL-ATLAS-050 | Soil | Surface or Root zone in m³/m³, frozen boolean |
| YEL-ATLAS-051 | Vegetation | NDVI or EVI index, season, mask, normal and baseline |
| YEL-ATLAS-052 | Pollution | NO2, SO2 or O3 Column in mol/m² or molecules/cm². TEMPO requires daylight true and North America domain |
| YEL-ATLAS-053 | Atmosphere | Inventory t CO₂e, Concentration ppm or Modeled flux g C/m²/day |
| YEL-ATLAS-061 | Coastal | Chlorophyll mg/m³ or Reflectance sr⁻¹, mask |
| YEL-ATLAS-062 | Productivity | GPP or NPP, Modeled, g C/m²/day |
| YEL-ATLAS-064 | Lake | Temperature °C or Chlorophyll mg/m³, mask and season |
| YEL-ATLAS-065 | Snow | Cover %, Water equivalent mm or Ice day in day of season, season |
| YEL-ATLAS-067 | Cryosphere | Sea ice area or Glacier area in km², Ocean heat in ZJ |

YEL-ATLAS-041, YEL-ATLAS-044 and YEL-ATLAS-048 use Regional events. Supply threshold in the header. Rows need sensor, UTC at to minute, kind (Thermal, Change, Flood, Drought or Water stress), state (Observed, Modeled or Forecast), signal, confidence in percent, coveragePct and resolutionM. Thermal observations are review flags. Threshold crossings cannot establish fires, facility losses or environmental attribution.

## Input

Under Macro open Leading indicators and activity. Use a local JSON file with permitted true, source (mode below), product, edition, method, unit and rows. Each row requires a stable id, region, release date, vintage (first known date) and citation. Use YYYY-MM-DD dates. Use one consistent edition and unit. The latest eligible release per ID wins, then the latest vintage, including the selected day. Use distinct IDs for separate observations. The filter searches calculated results. The reader is limited to 5 MB and 20,000 rows. No imagery or external API requests. All listed features are partial. Review product terms, coverage, assumptions and method independently.

## Reproduce

Run `node tests/test_surface_observations.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_surface_observations.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/surface-observations.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
