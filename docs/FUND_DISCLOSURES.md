# Fund disclosure review in Identity

YEL-TERMINAL-054 · private local search over public reports

Open **Fund disclosures**, choose an authorized extract and search for an authority, fund name, code, series, share class or accession. Select a matching filing. **Earlier reports** includes superseded versions. Clear the file or leave Identity to discard the data.

Use one JSON array of up to 500 reports, 10,000 eligible holding lines and 5 MB. Never load private positions, nonpublic filing sections or withheld lines. The public flags are declarations, with no independent verification or entitlement implied. The reader makes no network requests.

| Field | Meaning |
|---|---|
| public | Boolean true, required on each report and each holding |
| authority | EDINET, Open DART or SEC N-PORT |
| fund, name, series, shareClass | Exact reported identifiers and name. Use a distinct documented series-wide label only for a report filed at that level. |
| accession, source, currency | Unique filing reference within the group, source locator and three-letter reporting currency |
| period, filed, released, known | Period end, filing, public release and first knowledge dates in that order. YYYY-MM-DD. |
| strategy, fees, risks, liquidity, leverage | Verbatim disclosed text or null |
| holdings | Array of public lines or null if unavailable |

Each holding needs a unique row id, instrument description, type, source, marketValue, notional and exposure. Use null for absent amounts. Use the same reporting currency throughout. Never substitute a notional amount for reported exposure.

The lag counts calendar days from period end to public release. Eligibility requires knowledge by the cutoff. Choose the most recent eligible filing for each authority, fund, series, share class and period before filtering. Same-day conflicts require resolution outside the viewer. A replacement does not inherit missing positions. Source format normalization, actual access, confidential omissions, official classification review and independent QA remain open. This workflow does not compute NAV, performance or investor flows.

[Desktop synthetic example](design/review/fund-disclosures.png). Run `node tests/test_fund_disclosures.cjs` and `python3 tests/browser_fund_disclosures.py http://127.0.0.1:8765/` with a local financials fixture.
