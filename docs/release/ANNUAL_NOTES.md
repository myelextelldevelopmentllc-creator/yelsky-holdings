# Dated SEC notes in Models

Open a company in Models, choose Extended research, then expand Annual notes under the SEC snapshot. Change the filing cutoff to inspect eligibility. A report filed on the cutoff itself remains hidden. A later 10-K's comparative figures come from that later edition, even if the column refers to an earlier year. No upload, provider token or remote filing request is needed.

## Original annual forms

The packaged JSON contains selected historical amounts in millions of US dollars from two original 10-Ks. The report builder filters them by issuer and cutoff before publication. The filing desk checks those identities again, reconciles each revenue breakdown independently and checks principal totals. Each table opens its primary filing and SEC index. Use the displayed note number to locate the original passage. Subsequent filings require separate review.

| Issuer | Filing and fiscal year | Source notes |
| --- | --- | --- |
| Microsoft | [Filed July 29, 2026](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm) for June 30 | [10-K](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) notes 10, 17 and 18 |
| Apple | [Filed November 3, 2026](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm) for September 26 | [10-K](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm) notes 2, 10, 12 and 14 |

The change column subtracts FY2025 from FY2026 in reported units. Revenue shares and compensation intensity use the same filing's consolidated FY2026 revenue. Maturity shares use total principal. Different breakdowns describe overlapping sales. Reportable segments, countries and product groups cannot be added together.

## Retained Companyfacts

For other eligible US issuers and these two issuers, each financial packet may also carry historical ShareBasedCompensation and six long-term principal maturity facts, in unscaled USD. A tab with an older packet may lack this section. Each row is one retained US GAAP 10-K or 10-K/A accession and period. Only the periods in published statement history qualify. Expense requires 350–380 inclusive days. Principal requires an instant context. Preserve recorded zeros. Omit conflicting retained observations and leave absent buckets blank. A later comparative amount or amended filing alone does not establish a restatement.

This covers retained contexts only. Import-time collisions with identical database keys, non-US taxonomies, full amendment lineage and the broader filing corpus require separate checks. No estimated values are inserted. Issuer-specific segments and products for additional companies require primary-form evidence. The local inline XBRL reader remains available.

## Checks

Run `python -m unittest discover -s tests -p 'test_filing_notes.py'`, `node tests/test_filing_notes.cjs` and `python -m unittest discover -s tests -p 'test_public_notes_browser.py'` with the project UI dependencies and Chromium. Also run the filing vintage and issuer evidence regressions. A skipped browser test provides no acceptance evidence.
