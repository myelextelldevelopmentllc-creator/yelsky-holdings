# Reconcile a filed IFRS result to U.S. GAAP

**YEL-CORE-006, YEL-CORE-007, YEL-CORE-008 and YEL-CORE-012**

In an SEC report, open **Models → Open model → Three-statement model → Filed IFRS to U.S. GAAP reconciliation**. Select net income or shareholders’ equity and one published column. The panel is a historical example, independent of the model issuer. It does not change a model, accounting records or a screen. No import, subscription or live rate is required.

The example follows one [Alcatel-Lucent Form 20-F](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm) for the year ended December 31, 2006. The company filed as CIK 0000886125 under accession 0001308179-07-000075. The [SEC index](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/0001308179-07-000075-index.htm) reports a filing date of April 6, 2007 and acceptance at 17:29:57 Eastern that day.

## Selecting the evidence

The filing must be dated on or before **Filed through** and strictly before the report cutoff. April 7, 2007 is the first eligible report date, including for the comparative 2004 and 2005 columns. Those columns reflect the 2006 edition. They cannot establish the amounts originally published in earlier annual reports.

**Known to this catalogue** additionally requires **Recorded through** to include December 26, 2026, when this extract was reviewed. This independent date can be later than the date of the report being replayed. The controls operate on days. The acceptance time is evidence, with no assertion about intraday availability. Earlier or invalid cutoffs clear results and source links and disable export. Public examples are embedded in the application code.

**Export reconciliation** follows the selected column and rechecks eligibility. Rows distinguish printed figures, printed dashes and calculations. Use the section, role and measure before summing anything. The opening and closing amounts appear again in separate statement checks. A printed dash leaves the numeric cell blank. Zero is a numeric value. The CSV includes the fiscal period of the filing and the selected amount’s dates. Net income covers the calendar year. Equity is a balance at December 31, so its start is blank.

## Checking the arithmetic

Amounts are EUR millions unless the selected column says USD. The starting values come from the [IFRS income statement, F-5](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=Consolidated%20income%20statements) and [balance sheet, F-7](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=Liabilities%20and%20shareholders%E2%80%99%20equity). Subtract minority interests from the total to get the amount attributable to the parent. For example, the 2006 loss of 131 less 45 of minority income gives a parent loss of 176.

[Note 39, F-124](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=Note%2039%20-%20Reconciliation%20to%20U.S.%20GAAP) lists the issuer’s estimated adjustments. The panel adds the signed numeric entries once, including the separate tax effect. Printed dashes supply no amount to add. The difference equals the filed U.S. GAAP result less the sum of the parent IFRS amount and displayed adjustments.

| Statement | Column | IFRS parent | Adjustments | Arithmetic | U.S. GAAP filed | Difference | Note 40 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Net income or loss | 2004 EUR | 576 | −26 | 550 | 550 | 0 | 550 |
| Net income or loss | 2005 EUR | 930 | −167 | 763 | 763 | 0 | 763 |
| Net income or loss | 2006 EUR | −176 | −414 | −590 | −590 | 0 | −590 |
| Net income or loss | 2006 USD | −232 | −546 | −778 | −780 | −2 | −780 |
| Equity | 2004 EUR | 4,913 | 1,951 | 6,864 | 6,864 | 0 | 6,864 |
| Equity | 2005 EUR | 6,227 | 2,492 | 8,719 | 8,719 | 0 | 8,719 |
| Equity | 2006 EUR | 15,493 | 3,791 | 19,284 | 19,284 | 0 | 19,284 |
| Equity | 2006 USD | 20,446 | 5,004 | 25,450 | 25,450 | 0 | No USD column |

[Note 40, F-125](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=Summarized%20U.S.%20GAAP%20Consolidated%20Income%20Statements) checks net income separately from continuing and discontinued operations. For 2004 the reported 556 from continuing operations and loss of 6 from discontinued operations give 550. [Note 40, F-128–129](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=Classified%20Balance%20Sheet%20as%20of%20December) checks equity by subtracting both liability groups and minority interests from assets. That balance sheet contains EUR only. Its missing USD column stays unavailable.

## Reading the convenience translation

The footnotes to the Note 39 tables give USD 1.3197 per EUR on December 31, 2006. Only the 2006 USD convenience column shows the conversion check. The panel multiplies each displayed EUR figure by 13,197, retaining integer ten-thousandths of USD millions until display. It preserves the issuer’s printed dollar values. The conversion is independent of the accounting adjustments and uses no external fixing.

* The printed USD income lines sum to a loss of 778 million. Both notes report a loss of 780 million. The signed difference is −2 million.
* The displayed EUR loss of 590 million multiplied by 1.3197 gives a USD loss of 778.623 million. The reported dollar figure less that product is −1.377 million. This is a separate comparison.
* EUR equity of 19,284 million gives USD 25,449.0948 million at the stated rate. The reported USD figure exceeds the product by 0.9052 million.

The filing excerpt does not establish the unrounded figures or explain the dollar mismatch. No balancing entry is created.

## Scope and limits

The issuer used IFRS as adopted by the European Union. The [description of the combination](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=11%20months%20of%20results) explains that 2006 includes Lucent from December 1. The issuer presented the businesses going to Thales as discontinued under IFRS, including the 2004 and 2005 comparatives. [Note 38(l)](https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/alcatelform20f.htm#:~:text=continuing%2020.95%25%20interest%20in%20Thales) describes their classification as continuing under U.S. GAAP given the retained interest. Section links use browser text highlighting. Where highlighting fails, use the printed page or note number in the linked filing.

This review verifies one historical reconciliation at printed precision. The adjustments cannot be generalized to other issuers or later versions of either accounting standard. They do not infer equivalent XBRL tags, substitute for a restatement history or alter source permissions.

Run `node --test tests/test_filed_gaap_reconciliation.cjs` and `python -B tests/browser_filed_gaap_reconciliation.py` to verify the figures, source consistency, date controls, fail-closed behavior and downloads at seven widths.
