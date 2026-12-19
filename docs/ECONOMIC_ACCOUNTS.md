# Annual economic accounts

Macro → National, regional and federal accounts. Choose an analysis for its field guide. Load permitted local aggregate data, 5 MB and 10,000 rows maximum. Supply analysis, definition (official table, geography, measurement basis, frequency and coverage), rows, and priceBase for real or indexed series. For each area, category and year the latest known row wins. Source should identify the table and release. Use completed annual observations, USD millions unless stated, and never combine current prices with chained quantity indexes. Normalize suppression flags to null where supported. Omit incomplete records for identities requiring complete amounts. Verify underlying table bases before using this normalized reader.

Synthetic example

```json
{"analysis":"Industry specialization","definition":"Synthetic annual employment","rows":[
{"area":"Region","category":"Industry","year":2022,"known":"2025-01-01","source":"Synthetic","localIndustry":10,"localTotal":100,"nationalIndustry":100,"nationalTotal":2000},
{"area":"Region","category":"Industry","year":2023,"known":"2025-01-01","source":"Synthetic","localIndustry":15,"localTotal":110,"nationalIndustry":120,"nationalTotal":2200}]}
```

| ID | Interpretation |
|---|---|
| YEL-MACRO-054 | GDP less GDI is the discrepancy. Check domestic plus rest-of-world before IVA and CCAdj. Adding both adjustments should reproduce adjusted profits. Differences above 0.01 million are flagged for review, including rounding. |
| YEL-MACRO-055 | Saving divided by nominal disposable income. Use one population in persons for both real per-capita measures. No median inference. |
| YEL-MACRO-056 | Gross investment less economic depreciation. Stocks at current cost, quantity index and age remain separate. Never substitute book depreciation. |
| YEL-MACRO-057 | RPP minus 100 measures spatial difference from the US price level. No time inflation inference. Use official real per-capita values. |
| YEL-MACRO-058 | LQ divides local industry share by national industry share. Same-vintage adjacent years only. For base local jobs L, national growth g and national industry growth i, components are Lg, L(i−g) and observed local change less Li. |
| YEL-MACRO-059 | Sector-specific accounts retain their historical labels. Overlapping satellite accounts cannot be summed with GDP. |
| YEL-MACRO-060 | Equivalized household shares, weighting method and uncertainty accompany the top-to-bottom gap. Experimental unpaid production remains outside core GDP. |
| YEL-MACRO-072 | Fiscal years end September 30. One definition of agency and Treasury account per release. Compare agency outlays against included account outlays. Authority, obligations and disbursements are distinct. |

[Chromium fixture](design/review/economic-accounts.png) · tests/test_economic_accounts.cjs · tests/browser_economic_accounts.py. Independent reconciliation against live source tables remains open.
