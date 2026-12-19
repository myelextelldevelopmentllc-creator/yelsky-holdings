# Historical commercial vessel disclosures

Commercial fleet uses imo (seven-digit string with check digit), flag, registry, capacity or null, capacityBasis and unit (tonnes, TEU or m³). YEL-ATLAS-004, YEL-ATLAS-005, YEL-ATLAS-006, YEL-ATLAS-007 and YEL-ATLAS-014 show supplied parties. Each needs role (Registered owner, Disclosed beneficial owner, Manager, Operator, Charterer or Cargo party), organization true, name, evidence, start and end or null. No individuals.

YEL-ATLAS-011, YEL-ATLAS-012 and YEL-ATLAS-013 show capacity separately from cargoClass, low and high (both null if unknown), cargoUnit and cargoMethod. Never sum repeated party rows. YEL-ATLAS-015 notice is null or exact imo, authority, date, listVersion, reference and source status. No screening result is inferred.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Set commercialOnly true. Each row needs id, public true, date (before publication), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_asset_register.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_asset_register.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/asset-register.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
