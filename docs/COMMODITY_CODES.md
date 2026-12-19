# YEL-CORE-021 · Commodity classification converter

Use Identity → Commodity classification converter with an authorized local correspondence table. This private desktop reader supports HS, HTS, Schedule B, SITC, BEC and EBOPS as versioned labels. It only uses mappings present in the file. No reference data is bundled and no external lookup runs. Authoritative source coverage and edition-specific validation remain open for Global and Core.

Enter the original and destination editions exactly. Codes must be text to preserve leading zeros. Effective date selects a mapping's inclusive validity interval. Known through excludes rows unavailable on that date. The two controls cannot exceed the report date. A row must explicitly authorize its forward direction. No implicit inverse, prefix expansion, redistribution, series splicing or value allocation is performed.

Synthetic file example for demonstrating the input schema only

```json
[{
  "source": "HS", "edition": "2017", "original": "010001",
  "target": "HS", "destination": "2022", "converted": "010002",
  "start": "2022-01-01", "end": null, "known": "2022-02-01",
  "relation": "partial", "citation": "Synthetic example only"
}]
```

Use exact, partial or uncertain for relation. Origins counts distinct eligible original codes sharing that target. The view retains every eligible evidence record in source order and shows unsupported searches explicitly. Review many-to-many results by hand before comparing periods.

Developer checks use `node tests/test_commodity_codes.cjs`, `node tests/test_workbench_js.cjs` and `python3 tests/browser_commodity_codes.py http://127.0.0.1:9148/` against a local synthetic report. [Desktop evidence](design/review/commodity-codes.png) uses invented test codes. Independent QA remains pending.
