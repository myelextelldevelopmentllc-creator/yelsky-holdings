# Regional activity validation

YEL-ATLAS-038, YEL-ATLAS-045 and YEL-MACRO-050 use Activity validation. Specify one stable region, driver Weather or Night lights, driver unit, outputUnit, minimumCoverage in percent, seasonal baseline and trainThrough date. For each month (YYYY-MM), provide value, normal, normalKnown, inputKnown, coveragePct, masked true for filtered radiance and independent output. Release and vintage date the output. Use aggregated regional inputs.

Fit ordinary least squares with an intercept on at least three eligible training months. Driver deviation is value minus normal for weather and percent deviation for night lights. Holdouts start after the training month and require the driver before the output release. Report model and training-mean absolute errors. Adjusted output subtracts fitted weather sensitivity times deviation. Late revisions cannot enter training. This uses supplied seasonal normals and a small synthetic control. Representative historical validation, regional calibration and data rights remain open.

## Input

Under Macro open Leading indicators and activity. Use a local JSON file with permitted true, source (mode below), product, edition, method, unit and rows. Each row requires a stable id, region, release date, vintage (first known date) and citation. Use YYYY-MM-DD dates. Use one consistent edition and unit. The latest eligible release per ID wins, then the latest vintage, including the selected day. Use distinct IDs for separate observations. The filter searches calculated results. The reader is limited to 5 MB and 20,000 rows. No imagery or external API requests. All listed features are partial. Review product terms, coverage, assumptions and method independently.

## Reproduce

Run `node tests/test_activity_validation.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_activity_validation.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/activity-validation.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
