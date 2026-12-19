# Reviewed contract exposure

In Exposure, open Contract screener. Load a local array of confirmed analyst records. Enter a ten-digit issuer CIK, a decision date up to the report date, and one direction. Filter by party, ID, classifications or explicit sole sourcing. See the source links below the tables. Clearing the private evidence ledger also clears this screen. This independent file stays in memory. It cannot add, approve or export relationship graph evidence.

## Input example

This record is synthetic. Each record represents one distinct contract on the chosen reporting basis. Resolve amendments and duplicate identities before import. Use a valid HTTPS source URL, citation and reviewer. Dates are YYYY-MM-DD. The review date must be on or after the known date. Only active terms with both dates at or before the cutoff are eligible. The end date is exclusive. The analyst must verify the source, measurement and review status.

```json
[{
  "cik":"0000000001", "id":"A1", "party":"Example manufacturer",
  "direction":"purchase", "status":"confirmed", "reviewer":"Example reviewer",
  "start":"2024-01-01", "end":"2025-01-01", "known":"2024-01-02", "reviewed":"2024-01-05",
  "url":"https://example.invalid/agreement", "citation":"Example agreement section 4",
  "currency":"USD", "value":null, "country":"US", "commodity":"Copper",
  "transport":"Rail", "government":null, "regulation":null, "sourcing":"sole"
}]
```

| ID | Scope |
|---|---|
| YEL-EXPOSURE-008 | Disclosed full contract amount, duration and days remaining. |
| YEL-EXPOSURE-009 | Country shares of filtered known amounts in each currency. |
| YEL-EXPOSURE-010 | Explicit sole sourcing only. No inference from the supplier count. |
| YEL-EXPOSURE-011 | Commodity grouping and screening. |
| YEL-EXPOSURE-012 | Gross contractual currency amounts. No conversion, hedging or netting. |
| YEL-EXPOSURE-013 | Transport classification and concentration. |
| YEL-EXPOSURE-014 | Named government classification and concentration. |
| YEL-EXPOSURE-015 | Disclosed regulatory classification and concentration. |
| YEL-EXPOSURE-018 | Dated issuer, direction, party, ID, classification and source review screen. |

Unknown amounts remain null. Shares use the filtered known total per currency, with no percentage when that total is zero. Missing classifications have their own bucket. All measurements describe only this input file, with one classification per dimension. No automated feed, authentication of the reviewer's assertion, full supply-chain coverage, risk probability, accounting recognition, FX conversion or final Exposure design approval.

## Developer verification

`node tests/test_contract_scope.cjs` and `node tests/test_terminal_math.cjs` passed. Generate a local report using `python3 tests/browser_financials.py --fixture data/issuer-fixture`, serve over loopback and run `python3 tests/browser_contract_scope.py http://127.0.0.1:9153/`. Passed at 1280, 1440, 1920, 2560 and 3440 px with all eight groupings, missing values, source links, sole sourcing, date change and clearing. [Synthetic 1440 px example](design/review/contract-scope.png).

Route to Exposure for measurement review and separate independent QA. No release authority.
