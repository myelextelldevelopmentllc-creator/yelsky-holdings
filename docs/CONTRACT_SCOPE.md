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

## NASA Commercial Crew history

YEL-EXPOSURE-013 and YEL-EXPOSURE-014 include an independent historical selection under **NASA · Commercial Crew contracts and transport terms**. No file is needed. “Published through” includes the chosen day, up to the report date. Filter by carrier, value basis and source. “Awarded sole-source changes” includes only modifications explicitly identified that way by the selected award notices. Intent has a separate basis. Unknown sourcing remains unclassified.

Each row links to its own NASA release or inspector general report. The export preserves the reference, source URL, eligibility date and selected cutoff. The issue month stays distinct from the first eligible day. The February 2017 issue has no verified publication day here, so it appears from March 1. A later article confirming earlier activity becomes available on its publication date.

| First available here | Evidence | Meaning |
|---|---|---|
| 2014-09-16 | NASA 14-256 | Maximum potential firm fixed-price values and certification conditions. Test flights are separate from rotations. |
| 2015-05-27 to 2016-07-29 | NASA 15-105, 15-224, 15-240 and 16-080 | Four guaranteed orders, two for each carrier. Flight order and performance cannot be inferred. |
| 2017-03-01 | Kennedy Spaceport, February 2017, PDF p. 9 | Four additional rotations for each carrier, six each in all. No payment with these awards. |
| 2019-11-14 | NASA OIG IG-20-005, PDF p. 30 | Additional negotiated Boeing price above fixed prices on missions three to six. |
| 2020-11-10 | NASA Commercial Crew | SpaceX human rating ahead of Crew-1. |
| 2022-06-01 | NASA purchasing notice | Separately confirms the February Crew-7 to Crew-9 modification and proposes five more crew flights. The February award value is unavailable from this notice. |
| 2022-08-31 | NASA Crew-10 to Crew-14 award | Five additional missions and services. The exact increment and post-change total overlap. |
| 2025-11-24 | NASA and Boeing contract revision | Four definitive missions supersede the earlier six. Two options remain. Starliner-1 is cargo and validation. The subsequent crew rotations are conditional. |
| 2026-06-30 | NASA OIG IG-26-011, Figure 1 and PDF p. 26 | Rounded task-order contract values through April and a separate $17 million payment to accelerate two SpaceX flights. |
| 2026-09-18 | NASA Crew-15 to Crew-17 award | Three additional missions and related services. May intent is mentioned retrospectively. Readiness dates are plans. |

Ordered counts are snapshots, excluding options. A blank count means this record does not supply the cumulative scope. No amounts or counts are added across notices. Spending is identified only for the specifically documented payment. This selection cannot establish total outlays, recognized revenue, margins, program exclusivity or complete contract coverage. The private review queue and relationship graph are unchanged.

Run `node --test tests/test_crew_contracts.cjs` and `PYTHONPATH=.:tests python -B -m unittest discover -s tests -p 'test_crew_contracts_browser.py'` for publication cutoffs, source links and CSV checks against a local test report at seven widths from 320 to 3440 px.

## U.S. government sales in annual filings

YEL-EXPOSURE-006 and YEL-EXPOSURE-014 use the **Government sales** filter in **Reported customer, supplier and government concentration**. The sample comes from the report’s SEC archive. “Filings before” excludes the selected date. The earliest eligible day is the day after each filing. Group sales, contract ceilings, agency obligations, payments and remaining backlog measure different things. This review does not assign federal awards to a registrant or its subsidiaries.

The annual comparison requires one observation per fiscal year for the same CIK and customer scope, adjacent years, matching fiscal month and day, chronological filings, matching denominator labels and reported shares. Selecting an earlier cutoff removes later disclosures, links and calculations. A change in label is a reason to review the basis before calculating a trend. The screen makes no assumption about whether the economic definition changed.

| Fiscal year and filing | Filed claim | Calculation from disclosed inputs |
|---|---|---|
| Northrop Grumman [2024 10-K](https://www.sec.gov/Archives/edgar/data/1133421/000113342125000006/noc-20241231.htm) · filed 2025-01-30 | 87% of external customer sales | $35,436m / $41,033m gives 86.36%. Review the difference. |
| Northrop Grumman [2025 10-K](https://www.sec.gov/Archives/edgar/data/1133421/000113342126000003/noc-20251231.htm) · filed 2026-01-27 | 84% of external customer sales | $35,183m / $41,954m gives 83.86%. |
| Lockheed Martin [2024 10-K](https://www.sec.gov/Archives/edgar/data/936468/000093646825000009/lmt-20241231.htm) · filed 2025-01-28 | 73% of consolidated net sales, including 65% for Defense | Subtracting the rounded shares gives 8 percentage points outside Defense. |
| Lockheed Martin [2025 10-K](https://www.sec.gov/Archives/edgar/data/936468/000162828026004195/lmt-20251231.htm) · filed 2026-01-29 | 72% of consolidated sales, including 63% for Defense | Subtracting the rounded shares gives 9 percentage points outside Defense. |

Northrop’s “Sales by customer type” includes subcontracts with the U.S. government as ultimate customer. Its 2025 table repeats 87% for 2024. Filed shares fell 3 percentage points. Recomputing from the unrounded ratios of displayed amounts gives a 2.50 percentage point decline, with group sales down $253 million and total sales up $921 million. The review flag survives the comparison. Lockheed’s government contract risk factors expressly include the Defense share within the broader government figure. The 2025 statement uses “Department of War” and identifies the Department of Defense in the same passage. The two rows in one filing overlap.

The CSV retains the original 18 columns. A selection that includes government sales appends the prior filing, denominator, check status and separate changes from shares and amounts. Blank comparison fields mean the selection does not support that calculation. A zero is retained. Each statement and its filing index remain available separately. Check with `node --test tests/test_reported_dependencies.cjs` and `PYTHONPATH=.:tests python -B -m unittest discover -s tests -p 'test_reported_dependencies*.py'`.
