# Checking issuer and segment revenue

The December 25, 2026 SEC archive retains five years of **VITAS** sales as annual revenue for Chemed (CHE, CIK 0000019584). VITAS is one of two operating segments. Using that amount with company-wide earnings or cash flow overstates margins. Comparing it with the next year's company total also produces a false growth rate.

Open **CHE → Filing → Annual accounts → Issuer and segment revenue**. Each retained column links to the filing index, consolidated statement and segment disclosures. The CSV includes the source tag, dollars, filing and acceptance dates, decision cutoff and snapshot ID. The archive omitted fiscal starts. Those cells stay blank. Set **Filings before** to the filing date to exclude that edition and its links.

## Audited annual columns

The consolidated statements give total service revenues and sales directly. The segment tables give VITAS and Roto-Rooter separately. The amounts below are **USD thousands** for years ending December 31. The browser multiplies each by 1,000 for dollar display and export. The segment sum is a cross-check only.

| Year | VITAS | Roto-Rooter | Consolidated sales | Operating income | Archive sales scope |
| --- | ---: | ---: | ---: | ---: | --- |
| 2025 | 1,630,101 | 899,877 | 2,529,978 | 338,246 | Consolidated |
| 2024 | 1,530,978 | 900,309 | 2,431,287 | 366,493 | VITAS |
| 2023 | 1,315,065 | 949,352 | 2,264,417 | 340,569 | VITAS |
| 2022 | 1,201,564 | 933,399 | 2,134,963 | 343,496 | VITAS |
| 2021 | 1,261,246 | 878,015 | 2,139,261 | 343,038 | VITAS |
| 2020 | 1,334,667 | 744,916 | 2,079,583 | 389,680 | VITAS |

All four Form 10-Ks were accepted in Eastern Standard Time (UTC−05:00). Eligibility starts on the next calendar day because the screen uses an exclusive filing-date cutoff. A retained fiscal year becomes available with its actual source edition. The browser never substitutes an earlier document on rewind.

| Filed and accepted in New York | Annual columns | SEC index | Financial statements | Segment tables |
| --- | --- | --- | --- | --- |
| 2026-02-27 09:36:24 | 2025–2023 | [0001562762-26-000020](https://www.sec.gov/Archives/edgar/data/19584/000156276226000020/0001562762-26-000020-index.html) | [R2](https://www.sec.gov/Archives/edgar/data/19584/000156276226000020/R2.htm) | [2025 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276226000020/che-20251231x10k.htm) |
| 2025-02-28 09:01:12 | 2024–2022 | [0001562762-25-000038](https://www.sec.gov/Archives/edgar/data/19584/000156276225000038/0001562762-25-000038-index.html) | [R2](https://www.sec.gov/Archives/edgar/data/19584/000156276225000038/R2.htm) | [2024 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276225000038/che-20241231x10k.htm) |
| 2024-02-29 09:41:07 | 2023–2021 | [0001562762-24-000045](https://www.sec.gov/Archives/edgar/data/19584/000156276224000045/0001562762-24-000045-index.html) | [R2](https://www.sec.gov/Archives/edgar/data/19584/000156276224000045/R2.htm) | [2023 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276224000045/che-20231231x10k.htm) |
| 2023-02-27 10:14:48 | 2022–2020 | [0001562762-23-000057](https://www.sec.gov/Archives/edgar/data/19584/000156276223000057/0001562762-23-000057-index.html) | [R2](https://www.sec.gov/Archives/edgar/data/19584/000156276223000057/R2.htm) | [2022 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276223000057/che-20221231x10k.htm) |

## Reading the output

* Company-wide 2025 growth is 2,529,978 / 2,431,287 − 1, or **4.06%**. The archived 2024 VITAS amount would imply **65.25%**. In 2021 consolidated growth was **+2.87%**, while VITAS shrank **5.50%**.
* For 2022 the correct operating margin is 343,496 / 2,134,963 = **16.09%**. The archived cash flow of 309,886 less 57,325 of PP&E payments implies an FCF margin of **11.83%** on the same denominator. Dividing by VITAS sales gives 28.59% and 21.02%. Sharing a filing date and accession alone cannot establish a common scope.
* The review can show the consolidated figure alongside an archived segment amount. Only a selected and supported issuer figure can enter the annual chart, accounts, workbook, revision comparison, margin, growth or valuation assumption. Source data and saved runs stay unchanged. The comparison requires compatible fiscal periods and a common tag. An analyst can enter an explicit growth assumption independently.
* On this archive the display withholds four scores that use unsupported sales comparisons, including their ranks in new scans and exports. Strategy coverage is recounted. The unaffected event-driven rank remains 5,117. Existing run IDs, raw downloads and peer ranks are preserved. The screen does not recalculate historical peer percentiles.

## Scope and verification

This review covers these four filings and six years. The archive used `Revenues` for 2025 and `RevenueFromContractWithCustomerExcludingAssessedTax` for the five VITAS observations. No other issuer inherits that interpretation. Each reviewed tag must match its dollar amount, issuer, annual column, filing date and accession. A supplied start must be January 1 of that fiscal year. A detailed receipt also needs its own amount, dates, CIK, US GAAP taxonomy, form and USD unit and currency. A later bound receipt can repeat a confirmed total after its disclosure, but does not receive a reviewed filing link. Repeated periods or contradictory receipt dates cannot qualify for export.

The archive uses the 2025 filing for 2025, the 2024 filing for 2022–2024, the 2023 filing for 2021 and the 2022 filing for 2020. Check artifact 17860068200 from commit `1404e8518814e44c7eace4f42d16ac24e991f2b6`. Its `index-financials/0000019584.json` SHA-256 is `ca9cd1578c43a63c841f597f5242aefd0fca106e3d1fad22a2b8e89c8e355e88`.

Run `node --test tests/test_issuer_revenue_scope.cjs tests/test_sales_exclusions.cjs` for positive and adverse controls. Serve the candidate shell with that unmodified archive on loopback and run `python tests/browser_issuer_revenue_scope.py http://127.0.0.1:8000/` for the seven-width review. No import or live source connection is needed.
