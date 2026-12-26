# Published US trade network

YEL-EXPOSURE-032 · YEL-EXPOSURE-021 · YEL-MACRO-012 · YEL-MACRO-063

Open **Macro → Trade dependencies → US trade network** in an issuer report. The network uses the public US tables that accompany the report. Choose an Eastern cutoff, release, product, reporting window and direction. Filter on a source name or supplied code. Each arrow runs from the exporting economy to the importing economy. Select a partner in the chart or ledger for the exact operands and original source pages.

## Reading a link

An import into the US points from the partner to the United States. Its percentage is 100 × partner imports / published US imports from the world for that issue, product and period. An export uses the corresponding export denominator. Both directions use US evidence. The opposite direction is a second flow and cannot serve as the foreign reporter's mirror of the first. Trade values are USD millions.

For October 2026, Canada supplied 35,045.7 of the US customs import total of 387,158.9. The other direction was 30,149.6 of 227,158.9 in US exports free alongside ship, including re-exports. Limiting the table to Canada leaves the denominators unchanged. An Austrian motor vehicle import has no corresponding named export row. The US export total is available, but a bilateral reverse amount cannot be inferred.

Arrow width follows the square root of the percentage above a thin baseline so small positive values remain visible. The label gives the numerical share. Use Previous and Next for groups of six. The scrollable ledger retains every match including zeros, marks and missing comparisons. CSV exports the entire filtered ledger with publication, cutoff, period bounds, basis, both World totals, weights at calculated precision, evidence and confidence. Confidence describes the state of a published cell. It supplies no probability or rating of the partner.

## Evidence boundaries

| Source | Coverage | Treatment |
| --- | --- | --- |
| [Census and BEA CB 26-196 / BEA 26-53](https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf#page=55) | Supplemental exhibits 4 and [4a](https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf#page=60), PDF pp. 55–58 and 60–63. October and January–October 2025 and 2026, 233 named countries or territories in each table. | The December 8, 2026 release at 08:30 ET governs both years. Imports use customs value. Exports are F.A.S. The unadjusted figures are rounded to a tenth of a million. **(-)** means zero or below $50,000. Preserve the printed World row, which can include timing adjustments. |
| [Exhibit 18 register](COUNTRY_TRADE_SOURCES.md) | Ten monthly issues for January–October 2026 with 14 named import partners and 22 export partners, four product groups and a prior-month column. Year to date starts with the second issue. | World includes Other. **(-)** means zero or below $500,000. All vehicles and parts overlap both their subgroups and all goods. Keep repeated months and their vintages separate. |
| [BEA Table 2.2](https://apps.bea.gov/scb/issues/2019/10-october/pdf/1019-international-services-tables.pdf#page=6) · [services register](SERVICE_RELEASES.md) | The October 15, 2019 edition reports 72 named partners, total services and nine selected classes annually for 2016–2018. Each row links to the printed page and line. | **(D)** is suppressed. **(*)** is a small amount between zero and ±$500,000. A reported **0** remains numeric. Use the table's All countries total. Separate national categories and quarterly partner totals cannot establish a joint record. |

The network includes only named partners within one chosen table. Overlapping regions, residuals, windows and product totals cannot be combined. Missing values receive no weight. No inferred country codes, firm links, shipment claims, supply-chain dependence on an individual company or full-country concentration score are produced. This US slice does not establish worldwide coverage, a harmonized global commodity code, comprehensive service classifications, Comtrade access or redistribution rights.

## Dates, isolation and verification

The public issue day must precede the report's calendar date. Timed releases additionally require the selected Eastern minute to reach their embargo. A publication known only by day first appears at midnight the following day. A missing Eastern spring-forward hour is invalid. The chart checks a separate copy of each family against reviewed SHA-256 receipts using Web Crypto. Damaged families are withheld independently. Receipts detect accidental changes and cannot authenticate simultaneous changes to code and data.

The panel initializes on demand, makes no provider calls and stores no records. Source links open originals on user action. Optional private JSON and any company Exposure queue remain separate.

Use the assembled report tree that includes the motor and service producers. Run `node --test tests/test_published_trade_network.cjs` for all 300 issue/product/period/direction combinations and 10,360 directed rows. Run `python3 tests/browser_published_trade_network.py http://127.0.0.1:PORT/` against a December 25, 2026 issuer report with all three public packets. The test exercises seven viewport widths, follows keyboard selections and compares CSV downloads with the visible ledger. Its synthetic private control never enters public output.
