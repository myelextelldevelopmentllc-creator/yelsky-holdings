# Annual comparisons across reporting changes

**YEL-CORE-006, YEL-CORE-007, YEL-CORE-008 and YEL-CORE-012**

Open **Models → Annual statements · Filing receipts and ratios** on an SEC report. Choose a fiscal year and **Compare prior year**. A row marked **Reporting scope changed** retains both eligible source amounts and withholds the change and growth rate. The evidence link opens the issuer’s discontinued-operations note. **Review required** includes these lines. **Changed values** excludes them.

In **Factor history**, the affected revenue growth rate stays blank. Same-period operating margin and other eligible ratios remain available. An earlier factor cutoff can remove an input and the later note. In **Common-size trends**, eligible shares remain visible for each year. A percentage-point change is withheld if either the amount or its denominator crosses the break. Comparison CSV, Excel and print share the displayed selection, including the reason. When applicable, the comparison includes the filing date, accession and source for the change in scope. Missing changes and growth rates are blank numeric positions in the Excel worksheet. A new DCF revenue growth default is also withheld if the source pair crosses the break. Analyst inputs and stored model drafts remain separate.

## Verified 3M Company case

The reviewed annual filings cover CIK 0000066740. The April 1, 2024 Solventum separation led 3M to present the discontinued business separately in the 2024 Form 10-K. The [filing comparison](STATEMENT_BRIDGES.md) reconciles both earlier sales figures to the recast presentation. The reporting periods run January 1 through December 31. The amounts below are millions of US dollars.

| Income line | FY2020 original | FY2021 original | FY2022 original | FY2022 later | FY2023 original | FY2023 later | FY2024 later | FY2025 later |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Net sales | 32,184 | 35,355 | 34,229 | 26,161 | 32,681 | 24,610 | 24,575 | 24,948 |
| Cost of sales | 16,605 | 18,795 | 19,232 | 15,853 | 18,477 | 14,983 | 14,447 | 14,991 |
| Selling, general and administrative expenses | 6,929 | 7,197 | 9,049 | 7,232 | 21,526 | 19,198 | 4,221 | 3,997 |
| Research and development from Note 1 | 1,100 | 1,200 | 1,100 | 800 | 1,000 | 700 | 700 | — |
| Operating income or loss | 7,161 | 7,369 | 6,539 | 4,369 | −9,128 | −10,689 | 4,822 | 4,629 |
| Pretax income or loss | 6,795 | 7,204 | 6,392 | 4,204 | −9,688 | −11,271 | 4,819 | 4,213 |
| Income tax provision or benefit | 1,337 | 1,285 | 612 | 188 | −2,691 | −2,867 | 804 | 1,003 |
| Net income attributable to 3M | 5,449 | 5,921 | 5,777 | 5,777 | −6,995 | −6,995 | 4,173 | 3,250 |

The original and later statements agree on net income attributable to 3M, including the discontinued business. That line is a control outside the seven affected fields. Balances, cash flows, share prices and equity are outside this comparison rule. The policy neither supplies missing inputs nor overrides an existing tag, duration, date or identity check.

### Primary records

| Edition | Filed | EDGAR acceptance in New York | SEC evidence |
| --- | --- | --- | --- |
| FY2022 | 2023-02-08 | 12:59:49 EST | [Index](https://www.sec.gov/Archives/edgar/data/66740/000006674023000014/0000066740-23-000014-index.htm) · [Original FY2022 and FY2021 amounts in dollars](https://www.sec.gov/Archives/edgar/data/66740/000006674023000014/R3.htm) |
| FY2023 | 2024-02-07 | 09:25:16 EST | [Index](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/0000066740-24-000016-index.htm) · [Original annual statement](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/R3.htm) |
| FY2024 | 2025-02-05 | 09:57:15 EST | [Index](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/0000066740-25-000006-index.htm) · [Re-presented statement](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R3.htm) · [Note 2](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm) |
| FY2025 | 2026-02-03 | 16:13:35 EST | [Index](https://www.sec.gov/Archives/edgar/data/66740/000006674026000014/0000066740-26-000014-index.htm) · [Consolidated statement, FY2025 through FY2023](https://www.sec.gov/Archives/edgar/data/66740/000006674026000014/mmm-20251231.htm) |

The FY2023 and FY2024 editions provide the primary comparison. The other two filings corroborate adjacent years. Note 2 reports discontinued sales of 8,071 in FY2023 and 8,068 in FY2022. It also reports discontinued pretax amounts of 1,583 and 2,188, and tax provisions of 176 and 424. These differences reconcile to the statements. The note aggregates some operating expenses, so the individual spending rows come directly from the two consolidated statements.

The archive's `ResearchAndDevelopmentExpense` has a narrower definition. The accounting policy in Note 1 of the [2022](https://www.sec.gov/Archives/edgar/data/66740/000006674023000014/mmm-20221231.htm), [2023](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/mmm-20231231.htm) and [2024](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/mmm-20241231.htm) filings gives the separate amounts to the nearest tenth of a billion dollars. The FY2024 statement also reports a broader issuer concept, `mmm:ResearchDevelopmentAndRelatedExpenses`, of 1,085, 1,154 and 1,160 million. Using the narrower disclosed figures, FY2023 versus FY2022 changes by −100 million, or −12.5%, subject to rounding. The [FY2025 note](https://www.sec.gov/Archives/edgar/data/66740/000006674026000014/mmm-20251231.htm) defines these expenses without an equivalent separate numeric series. The reader does not fill that gap with the broader figure.

## What the reader checks

* The public filing cutoff is exclusive. The comparison evidence becomes available for a cutoff of February 6, 2025 or later. The original filing remained eligible before that date. This reconstruction uses public dates. It does not establish intraday availability, the original announcement time or the state of a privately recorded ledger.
* The reader checks the filing day, annual form, three actual fiscal year ends and reviewed amounts for each named edition. A supplied start must be January 1 of that year. Legacy receipts without starts remain undated. A receipt that contradicts a named column cannot support an amount or link. Other lines remain independently available. If one accession carries contradictory filing dates, the common receipt check withholds that accession.
* After the change, comparisons touching the reviewed annual columns check the basis of each amount, including the outer FY2020 and FY2025 columns. A later date alone cannot turn an old amount into a continuing-operations amount. An amendment containing an unrecognized amount does not establish comparability, even if it carries both years. Original-to-original and continuing-to-continuing comparisons remain eligible when the other checks pass.
* A purported early release of the latest annual column cannot use a future filing as corroboration. For example, a cutoff on February 3, 2026 still excludes the FY2025 comparison. An earlier factor cutoff restores that restriction even after opening the complete history.
* The December 19 and December 25, 2026 archives contain FY2022 sales of 26,161 million from the FY2024 filing, but FY2021 sales of 35,355 million from the FY2022 filing. Comparing those receipts would imply a 26.005% decline. Original FY2022 sales of 34,229 million give a 3.185% decline on that earlier basis. Neither number is substituted for the unavailable continuing-operations comparison.
* The archives use `RevenueFromContractWithCustomerExcludingAssessedTax` for these observations. The R3 statement presents `Revenues`. The amounts agree. The consumer still checks the two actual input tags and imposes an additional presentation constraint. It never converts one taxonomy concept into another.

This review is limited to documented annual statement changes. Equal amounts alone do not prove comparability for an unreviewed issuer or period. Other issuers, later revisions and additional affected lines require independent review. The guard operates in the browser. Historical screen runs, selection factors, external APIs and the Python publisher need independent controls, particularly for five-year growth, growth consistency and margin stability across the break. No stored observation or ranking is rewritten.

## Local verification

Run `node --test tests/test_sales_representations.cjs`. For browser checks, serve the current application with the December 19 or December 25, 2026 archived SEC data on loopback, including its original financial history files. Run `python -B tests/browser_sales_representations.py http://127.0.0.1:PORT/`. The seven widths cover the raw observations, review and change filters, factor date reversal, common-size ratios, valid adjacent years and actual CSV and Excel downloads. All external requests are blocked.
