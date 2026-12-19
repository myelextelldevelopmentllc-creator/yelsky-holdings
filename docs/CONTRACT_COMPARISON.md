# Contract comparison and supplier disruption

YEL-EXPOSURE-025 and YEL-EXPOSURE-016 · optional calculations inside the local [contract screener](CONTRACT_SCOPE.md)

Provide two distinct ten-digit company CIKs. Select one date, direction and group. Remove text and sole-source filters. For each contract supply a common comparable basis label and a boolean complete flag. True means the reviewer has verified full coverage for that issuer, date, direction and currency in the file. Do not mark a sample complete.

The comparison shows shares of known active contract amounts. It subtracts the second share from the first in percentage points only when the group is classified, both shares exist and both currency books are complete. Absent groups remain unknown. Verify comparable terms, coverage, unit and time horizons before interpretation.

For a hypothetical purchase disruption enter a third CIK and a percentage between 0 and 100. Supply partyCik and linkCitation on each contract. The dated contract review must cover that identity link. Never match by party name alone. Include the complete purchase records of upstream suppliers on the same basis. The interface reads records only. Nothing is promoted to the relationship graph.

* Direct share equals the disruption percentage times the fraction purchased from the named supplier.
* For each other positive purchase, multiply its share by the intermediate supplier's fraction purchased from the shocked supplier in the same currency and by the disruption percentage. Sum these contributions. Do not follow another link through direct purchases.
* Missing primary links, incomplete value coverage and zero denominators withhold the calculation. Missing upstream books, incomplete links and a path returning to the focal issuer withhold indirect and combined results. Shares remain specific to the reported currency. No currency conversion or pooling.

In the [synthetic test](design/review/contract-comparison.png), direct purchases are 100 of 400. The intermediary supplies 300 of 400 and buys 200 of 500 from the shocked party. At 50% disruption the direct share is 12.5%, indirect share 15% and combined share 27.5%. The peer's 100% direct dependency gives 50%. These are linear sensitivities of supplied contract amounts, without inventory, substitutions, timing or margin effects. They do not estimate lost sales or profits.

Run `node tests/test_contract_comparison.cjs` and `python3 tests/browser_contract_comparison.py http://127.0.0.1:8765/` against the local synthetic financials fixture. Provider review, evidence completeness, independent scenario validation, broader graph behavior and visual acceptance remain open.
