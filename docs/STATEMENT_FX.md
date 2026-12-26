# Balance sheet translation

**YEL-CORE-006, YEL-CORE-007, YEL-CORE-008 and YEL-CORE-012**

Open **Identity → Balance sheet translation · Ellomay Capital · EUR to USD**. Choose a public cutoff and statement date. The latest eligible filing is selected initially. Choosing a specific fixing requires that exact date. If the cutoff removes a selected fixing, select an available statement to continue.

The table compares 12 consolidated IFRS statement lines per year. Each row retains its euro amount, the issuer’s convenience translation, the prior euro comparative, the reported statement label and the IFRS QName. **Export statement check** writes the displayed edition with the complete source and cutoff fields. The spelling of the 2024 current assets label follows EDGAR’s R3 table.

Enter an optional **Local EUR amount** in euros, with a maximum of 15 whole digits and two decimal places. The calculator uses the displayed issuer rate and keeps five product decimals. For example, EUR 1,234.56 at 1.174 gives USD 1,449.37344. The amount stays in the tab, is excluded from downloads and clears on a date or filing change, closing the panel or leaving Identity.

## Evidence and precision

Ellomay Capital Ltd. (CIK 0000946394) presents euros and US dollars in thousands. In each annual report, Note 3 describes year-end translation for the reader’s convenience. This is the issuer’s representative reference rate, expressed as **US dollars for one euro**. The disclosure does not establish an executable quote, a settlement amount, the exact instant of the fixing or the conversion rate available to an investor.

| Fixing | USD per EUR | Accepted in New York | Filed | Primary SEC sources |
| --- | ---: | --- | --- | --- |
| 2024-12-31 | 1.041 | 2025-04-30 16:20:22 EDT | 2025-04-30 | [Index](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/0001213900-25-037643-index.htm) · [20-F](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/ea0238513-20f_ellomay.htm) · [Statement](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/R3.htm) · [Presentation currency](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/R9.htm) |
| 2025-12-31 | 1.174 | 2026-04-30 19:32:38 EDT | 2026-05-01 | [Index](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/0001213900-26-050533-index.htm) · [20-F](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/ea0286054-20f_ellomay.htm) · [Statement](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/R3.htm) · [Convenience translation](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/R9.htm) |

The calculation multiplies the euro column by 1,000, then by the exact decimal rate shown in Note 3. The difference equals the reported dollar column times 1,000 less that product. Positive differences mean the issuer’s presentation is higher. Products of whole thousands and these three-place rates are whole dollars.

| Total assets at | EUR thousands | USD thousands as presented | Calculated USD | Presented less calculated USD |
| --- | ---: | ---: | ---: | ---: |
| 2024-12-31 | 677,257 | 705,000 | 705,024,537 | −24,537 |
| 2025-12-31 | 843,515 | 990,404 | 990,286,610 | 117,390 |

The source rates and amounts have limited displayed precision. The differences alone cannot identify unrounded inputs, establish an accounting error or justify replacing a filed value. The values and notes were checked against both primary filings and their rendered SEC statement tables. The [2025 cover](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/R1.htm) flags a correction. The issuer points to a reclassification of comparative subsidy revenue in Note 18A. All 12 selected 2024 balance sheet amounts agree with the comparative figures in the 2025 edition.

Each original EUR, presented USD and comparative EUR column must reconcile current and noncurrent assets, current and noncurrent liabilities, parent and noncontrolling equity, and total liabilities plus equity. The 2023 comparative stays in euros. No rate is carried, inverted or obtained from another source. The statement labels are tied to these reported concepts and periods only. This review does not implement a general IFRS mapping, change screening inputs or enable an external FX provider.

## Two cutoffs

* **Public record** includes a filing through its filing day, subject to the report’s exclusive cutoff. The after-hours April 30, 2026 acceptance remains visible as metadata when the May 1 filing becomes eligible. It cannot release the 2025 balance sheet on April 30.
* **Known to this catalogue** also requires the selected recorded day to reach December 26, 2026. The recording stamp of 07:27:29 UTC marks this review. The separate day filter permits a later catalogue review of an earlier public record. The view makes no claim about intraday historical availability.

Records are local and limited to these two accessions. The source edition checks detect accidental changes to the captured fields and fail closed on missing or duplicate eligible receipts. They cannot authenticate a filing. New observations need independent source review and separate receipt identifiers.

## Offline verification

Run `node --test tests/test_statement_fx.cjs tests/test_statement_editions.cjs`, `python -B -m unittest discover -s tests -p 'test_statement_fx.py'` and `python -B tests/browser_statement_fx.py` from the repository root. The Python tests use the existing Decimal ledger in memory, including the independent public and first-known cutoffs. Browser checks block external requests, exercise seven widths and recalculate each exported amount.
