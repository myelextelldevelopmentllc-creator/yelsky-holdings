# Dated facilities · YEL-ATLAS-040 and YEL-ATLAS-043

In Atlas open Energy facilities and issuer relationships. Select a permitted local JSON file up to 5 MB with 10,000 combined versions. Use Through to replay the latest known version of each asset and link ID and then test its effective interval. Use inclusive start and exclusive end, null for open-ended. Keep the same ID for a correction or closure, distinct IDs for successor links or separate physical assets. Use a new link ID when an owner changes. Reconcile conflicting source identities beforehand.

Synthetic format example

```json
{"assets":[{"id":"A","known":"2020-03-01","start":"2020-01-01","end":null,"source":"Synthetic","kind":"Pipeline","name":"Test","aliases":["North"],"coordinates":[[179,15],[-179,16]]}],
"links":[{"id":"R","known":"2021-03-01","start":"2021-01-01","end":null,"source":"Synthetic","asset":"A","company":"One","cik":"0000000001","role":"Operator"}]}
```

Use Refinery or Offshore for a single coordinate pair and Pipeline for 2–2,000 ordered pairs. Use supplied WGS84 longitude and latitude in decimal degrees. Inspect one record in World. Segments follow the shortest longitudinal direction and split at the date line. Geometry is user-supplied and not a surveyed route. The marker is independent of Atlas CSV output. Use Owner or Operator only when separately evidenced. CIK links use stable IDs, never name matches. Shared aliases are flagged. Verify the CIK, legal entity and ownership independently. Unmatched links are counted separately.

[Chromium fixture](design/review/energy-assets.png) · tests/test_energy_assets.cjs · tests/browser_energy_assets.py. Atlas visual sign-off and independent evidence review pending.
