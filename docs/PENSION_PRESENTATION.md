# 3M pension accounting and annual comparisons

YEL-CORE-007, YEL-CORE-008, YEL-CORE-012, YEL-TERMINAL-018, YEL-TERMINAL-019, YEL-TERMINAL-020, YEL-TERMINAL-021, YEL-TERMINAL-022 and YEL-TERMINAL-030.

## What changed

In the first quarter of 2021, 3M changed the method for measuring fixed income securities in its pension and postretirement plan assets. It switched from a smoothed calculated value to fair value and applied the change retrospectively. The [Q1 disclosure](https://www.sec.gov/Archives/edgar/data/66740/000155837021004896/R17.htm) [filed April 27, 2021](https://www.sec.gov/Archives/edgar/data/66740/000155837021004896/0001558370-21-004896-index.htm) discusses the policy. The reviewed annual amounts below come from the [2021 10-K, Note 1](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm) [filed February 9, 2022](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/0000066740-22-000010-index.htm). The exclusive annual filing cutoff first admits that evidence on February 10, 2022.

| USD millions | 2019 original | 2019 adjusted | 2020 original | 2020 adjusted | 2021 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Income before tax | 5,712 | 5,643 | 6,711 | 6,795 | 7,204 |
| Income tax expense | 1,130 | 1,114 | 1,318 | 1,337 | 1,285 |
| Net income attributable to 3M | 4,570 | 4,517 | 5,384 | 5,449 | 5,921 |
| Retained earnings at December 31 | 42,135 | 42,130 | 43,761 | 43,821 | 45,821 |

The matched comparison for 2021 is 5,921 / 5,449 − 1 = **8.66214%**, a gain of $472 million. Using the older $5,384 million would give 9.97400% and a $537 million gain. Both prior observations stay inspectable. Comparisons crossing the accounting change or relying on an unverified amendment have no delta or growth. The 2020 versus 2019 comparison works on either consistent basis. The original reports show an $814 million increase, and the adjusted reports show a $932 million increase.

In 2020, the $60 million increase in retained earnings offset an equal reduction in accumulated other comprehensive income. Total 3M shareholders’ equity stayed at $12,867 million. The adjustments within operating cash flow sum to zero in 2019 (−53 + 69 − 16) and 2020 (+65 − 84 + 19). The filed operating cash totals stay at $7,070 million and $8,113 million respectively. Net sales, operating income, total equity and cash flows retain their independent comparisons. A return or cash conversion ratio for a single year can remain available even when the comparison across years is withheld.

## Reproduce the review

In Models select **MMM**, open the annual receipts, choose December 31, 2021 and compare prior year. Filter for net income. The unchanged December 25 archive contains the revised 2020 figure. The loopback test supplies the original 2020 amount and its original SEC receipt at 320 and 1440 pixels. It checks that the change and growth cells stay blank and the note travels with the Excel comparison. The other five widths verify the actual archived $472 million increase. The separate operating-margin check compares the supplied 3M continuing margin with verified same-filing inputs before the signal, saved rank or default can be shown. It preserves the input objects and does not calculate a replacement score.

Run `node --test tests/test_pension_scope.cjs tests/test_screen_recast.cjs` and `python3 tests/browser_trailing_statement_scope.py http://127.0.0.1:8765/` against the December 25 SEC archive with the current UI. The review concerns CIK 0000066740 and these annual presentations. The later Solventum separation has its own dates and affected lines in [Sales representations](SALES_REPRESENTATIONS.md).

## Primary SEC sources

* [FY2019 filed February 6, 2020](https://www.sec.gov/Archives/edgar/data/66740/000155837020000581/0001558370-20-000581-index.htm) includes the original [income statement](https://www.sec.gov/Archives/edgar/data/66740/000155837020000581/R2.htm) and [balance sheet](https://www.sec.gov/Archives/edgar/data/66740/000155837020000581/R4.htm), including the 2018 comparison.
* [FY2020 filed February 4, 2021](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/0001558370-21-000737-index.htm) includes the original [income](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R2.htm), [balance sheet](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R4.htm), [changes in equity](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R6.htm) and [cash flows](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R9.htm).
* FY2021 includes the adjusted [income](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R3.htm), [balance sheet](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R5.htm), [changes in equity](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R7.htm) and [cash flows](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R10.htm).
* [FY2022 income](https://www.sec.gov/Archives/edgar/data/66740/000006674023000014/R3.htm) and [equity](https://www.sec.gov/Archives/edgar/data/66740/000006674023000014/R7.htm) filed February 8, 2023 and [FY2023 statements](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/mmm-20231231.htm) filed February 7, 2024 carry forward adjusted figures. The equity statement also shows the opening balance.
