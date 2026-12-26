# Trailing operating cash, payments and free cash flow

YEL-CORE-007, YEL-CORE-008, YEL-CORE-012, YEL-TERMINAL-016, YEL-TERMINAL-017, YEL-TERMINAL-020, YEL-TERMINAL-021 and YEL-TERMINAL-029

On new SEC issuer reports the publisher rechecks each candidate trailing result against the filed annual pair and both interim pairs. The annual pair must be eligible for the latest year. Each interim pair must share an accession, filing date, form, currency and exact reporting window. Each public observation must precede the selected calendar day. The publisher checks US GAAP net cash provided by operating activities and payments to acquire property, plant and equipment, both in USD. A nonnegative payment is deducted.

The current interim period starts the day after the fiscal year ends. Its comparative starts when the annual period began. Both interim windows must match in duration within seven days and occupy the same quarter, half-year or nine-month band. A repeated equivalent frame does not add a second payment. A competing start, form, amount or date prevents a single matched observation. Each published interim receipt retains the issuer, original tag, start, end, filing day, form, accession, amount, unit and taxonomy.

Compute operating cash and payments separately. Each is the annual amount plus current year to date less comparable prior year to date. Free cash flow is the difference between the two reconciled totals. The issuer must represent a comparable reporting entity across all three periods. The historical snapshot and legacy calculator remain separate from this public report check.

## Filing references

| Issuer | Annual disclosure | Interim disclosure | Reconciliation |
|---|---|---|---|
| Microsoft | [FY June 2026](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm) | [September 2026](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm) | USD millions. 66,987 + 18,633 − 25,663 = 59,957 |
| 3M | [FY December 2025](https://www.sec.gov/Archives/edgar/data/66740/000006674026000014/0000066740-26-000014-index.htm) | [September 2026](https://www.sec.gov/Archives/edgar/data/66740/000006674026000311/0000066740-26-000311-index.htm) | USD millions. 1,396 + 1,342 − 61 = 2,677 |
| Virco | [FY January 2026](https://www.sec.gov/Archives/edgar/data/751365/000162828026024204/R10.htm) | [July 2026](https://www.sec.gov/Archives/edgar/data/751365/000162828026060657/R7.htm) | USD thousands. −6,695 − 4,114 + 19,642 = 8,833 |
| Katapult | [FY December 2025](https://www.sec.gov/Archives/edgar/data/1785424/000162828026016661/kplt-20251231.htm) | [September 2026](https://www.sec.gov/Archives/edgar/data/1785424/000178542426000009/kplt-20260930.htm) | Withheld. On August 11 the legal and accounting acquirers differed. The November 13 filing treats CCFI as the accounting acquirer. Its comparative cash flows cannot be combined with the former Katapult fiscal year. |

The Katapult hold is scoped to the documented change. A common CIK alone cannot certify a continuous accounting entity. Equivalent mergers require their own source review. A later restatement may require new evidence. Old reports without full receipt details cannot establish new publication parity by themselves.

Run `python3 -m unittest discover -s tests -p test_trailing_publication.py -v` on the combined implementation with SEC version retention. These tests locally re-express the cited values and include artificial adverse controls. They make no live requests.
