# Reconcile annual statement changes

**YEL-CORE-006, YEL-CORE-007, YEL-CORE-008 and YEL-CORE-012**

Open **Identity → Statement changes · revenue classification and currency**. Choose a filing pair and a public cutoff. The view reads four selected Forms 20-F and two Forms 10-K locally. No file import, external price or FX service is required. **Export comparison** includes both accessions, the filing and acceptance dates, the original documents, statement links, units, comparison dates and calculated amounts.

Each comparison uses a fixed pair of editions. Later disclosures elsewhere in the report leave that pair intact. A filing must be public by the selected day and strictly before the report cutoff. **Known to this catalogue** also requires the recorded day, December 26, 2026. The recorded date describes this review independently of the report date. There is no intraday backtest. If either edition is absent, the view clears all values and links and disables the export.

## Reading revenue changes

The **presentation change** equals the prior-year amount in the later edition less the amount for that same year in the earlier edition. The annual change and growth both use the two adjacent fiscal years in the later edition. Each year runs from January 1 through December 31. Annual growth is 100 times the annual change divided by the positive prior amount. The table shows three decimal places, and the export retains up to six. A blank export cell represents an unavailable amount or inapplicable calculation. A numeric zero represents an observed or calculated zero.

### Ellomay Capital Ltd. · CIK 0000946394

Note 18A uses thousands of euros. The 2025 filing presents subsidies separately and marks both comparative years as reclassified. The table keeps the earlier figures, without estimating how subsidies were previously allocated.

| Measure | FY2024 in 2024 filing | FY2024 in 2025 filing | FY2025 | Same-filing growth |
| --- | ---: | ---: | ---: | ---: |
| Solar electricity | 25,373 | 22,853 | 25,028 | 9.517% |
| Gas and power from anaerobic digestion plants | 15,094 | 11,574 | 8,863 | −23.423% |
| Subsidies | No separate line | 6,040 | 8,936 | 47.947% |
| Total revenues | 40,467 | 40,467 | 42,827 | 5.832% |

Mixing the old solar amount with the new year's revenue reverses the sign of growth. The revised 2023 components are 29,801, 17,628 and 1,406. Their sum of 48,835 exceeds reported revenue of 48,834 by one thousand euros. **Total less components** retains the signed difference of −1. The reader uses the filed total and computes no growth rate on a residual. The cause of this difference is unresolved. The earlier FY2023 figures also agree with the original [2023 Note 18A](https://www.sec.gov/Archives/edgar/data/946394/000121390024034140/R23.htm), which is a corroborating source outside the pair.

| Edition | SEC acceptance in New York | Filed | Evidence |
| --- | --- | --- | --- |
| FY2024 | 2025-04-30 16:20:22 EDT | 2025-04-30 | [Index](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/0001213900-25-037643-index.htm) · [Cover](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/R1.htm) · [20-F](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/ea0238513-20f_ellomay.htm) · [Note 18A](https://www.sec.gov/Archives/edgar/data/946394/000121390025037643/R24.htm) |
| FY2025 | 2026-04-30 19:32:38 EDT | 2026-05-01 | [Index](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/0001213900-26-050533-index.htm) · [Cover](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/R1.htm) · [20-F](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/ea0286054-20f_ellomay.htm) · [Note 18A](https://www.sec.gov/Archives/edgar/data/946394/000121390026050533/R24.htm) |

Both covers flag corrections. Each explanatory note describes its own scope. The 2024 filing discusses Note 8, moving approximately EUR 2.5 million at December 31, 2023 and EUR 2.4 million at January 1, 2023 from pumped storage to solar plants. Aggregate fixed assets were unchanged. The 2025 filing instead discusses Note 18A and the comparative subsidy presentation. The revenue extract uses the note's displayed labels. No individual XBRL QName is inferred from this narrative disclosure.

### Nokia Corporation · CIK 0000924613

The comparison uses consolidated net sales in millions of euros and the IFRS concept RevenueFromContractsWithCustomers. Nokia presented Submarine Networks as discontinued starting in the second quarter of 2024. Its discontinued net sales agree with the differences between each earlier and later prior-year amount. The **Discontinued** column shows positive amounts removed, so no further subtraction is necessary after applying the signed presentation change.

| Prior year | Earlier sales | Discontinued | Continuing sales | Following year continuing sales | Growth |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2023 | 22,258 | 1,120 | 21,138 | 19,220 | −9.074% |
| 2022 | 24,911 | 1,150 | 23,761 | 21,138 | −11.039% |

* The FY2023 [20-F](https://www.sec.gov/Archives/edgar/data/924613/000092461324000013/nok-20231231.htm) was [filed February 29, 2024](https://www.sec.gov/Archives/edgar/data/924613/000092461324000013/0000924613-24-000013-index.htm). EDGAR accepted it at 11:48:06 EST. See [net sales](https://www.sec.gov/Archives/edgar/data/924613/000092461324000013/R3.htm).
* The FY2024 [20-F](https://www.sec.gov/Archives/edgar/data/924613/000092461325000008/nok-20241231.htm) was [filed March 13, 2025](https://www.sec.gov/Archives/edgar/data/924613/000092461325000008/0000924613-25-000008-index.htm). EDGAR accepted it at 13:24:32 EDT. See [continuing net sales](https://www.sec.gov/Archives/edgar/data/924613/000092461325000008/R3.htm), [accounting policy](https://www.sec.gov/Archives/edgar/data/924613/000092461325000008/R20.htm) and [discontinued net sales](https://www.sec.gov/Archives/edgar/data/924613/000092461325000008/R50.htm).

### 3M Company · CIK 0000066740

3M completed the separation of Solventum on April 1, 2024. The 2024 Form 10-K presents historical results of that business in discontinued operations. The US GAAP consolidated line is **Net sales** (`us-gaap:Revenues`), in millions of US dollars. The 2023 and 2024 covers both set the financial statement error correction flag to false. A change of presentation can affect the comparison even without that flag.

| Following fiscal year | Earlier prior sales | Prior discontinued | Continuing prior denominator | Following year continuing sales | Annual change | Growth |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2024 | 32,681 | 8,071 | 24,610 | 24,575 | −35 | −0.142% |
| 2023 | 34,229 | 8,068 | 26,161 | 24,610 | −1,551 | −5.929% |

The 2024 comparison uses 24,610 as the denominator. Using 32,681 from the earlier filing would imply a misleading decline of 24.803%. In 2023 the denominator is 26,161. Both ratios use the reported continuing sales in the 2024 filing. The 1,987 of discontinued sales for 2024 is a separate observation and is never subtracted from the 24,575 of continuing sales. Supply and transition agreements remain on the basis 3M reported. The view makes no estimate of sales had the separation occurred earlier.

| Edition | Accepted in New York | Filed | Primary SEC records |
| --- | --- | --- | --- |
| FY2023 | 2024-02-07 09:25:16 EST | 2024-02-07 | [Index](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/0000066740-24-000016-index.htm) · [Cover](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/R1.htm) · [10-K](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/mmm-20231231.htm) · [Net sales](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/R3.htm) |
| FY2024 | 2025-02-05 09:57:15 EST | 2025-02-05 | [Index](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/0000066740-25-000006-index.htm) · [Cover](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R1.htm) · [10-K](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/mmm-20241231.htm) · [Net sales](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R3.htm) · [Discontinued operations in Note 2](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm) |

The “Total Company” and “Worldwide” lines in the [2023 revenue note](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/R12.htm) and [2024 revenue note](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R13.htm) corroborate all six income statement amounts. The exported QName follows the consolidated income statement in R3. Agreement of amounts alone does not establish that another taxonomy concept has the same scope.

The annual pair becomes eligible when both 10-Ks are available. The filing date used here establishes availability of these specific columns. It makes no claim about the first public announcement or earlier interim disclosures. No US GAAP amount is combined with an IFRS amount or translated at another issuer’s convenience rate.

## Ellomay currency comparison

Each of the 12 lines uses the same IFRS QName across both consolidated statements. The 2025 comparative in euros must match the 2024 amount. See [the original statements and rate notes](STATEMENT_FX.md). The rates are US dollars per euro at December 31 of each year. The 2024 rate is 1.041 and the 2025 rate is 1.174. The statement columns are thousands. The following calculation uses whole currency units.

1. Multiply the euro balance change by the prior displayed rate.
2. Multiply the ending euro balance by the change in displayed rates. This ordering assigns the interaction between balances and rates to the rate effect.
3. For each period, subtract euros times the displayed rate from presented dollars. Subtract the earlier residual from the later residual.
4. The three signed terms must sum exactly to the change in reported dollars.

| Line | Euro movement at earlier rate in USD | Rate effect in USD | Residual change in USD | Presented USD change |
| --- | ---: | ---: | ---: | ---: |
| Cash and cash equivalents | 48,385,680 | 11,652,662 | 13,658 | 60,052,000 |
| Restricted cash | 0 | 87,248 | −248 | 87,000 |
| Total assets | 173,074,578 | 112,187,495 | 141,927 | 285,404,000 |

These are convenience translations. The residuals reflect differences from products of displayed amounts and rates. They cannot identify exact unrounded inputs, establish a misstatement, measure realized currency gains or attribute operating cash flow. The decomposition changes no stored facts, screening values or exchange-rate entitlements.

Run `node --test tests/test_statement_bridges.cjs tests/test_statement_fx.cjs tests/test_statement_editions.cjs` and `python -B tests/browser_statement_bridges.py` locally. The browser checks block external requests, use seven widths and recompute the exported changes using decimal arithmetic.
