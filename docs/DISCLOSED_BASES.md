# Annual and interim statement comparisons

These are narrow presentation checks against named SEC statements. The original receipts, amounts and filing dates stay intact. They do not authorize extrapolation to another issuer, currency, restatement, or later period. Published comparisons use the report's exclusive filing-day cutoff. A change disclosed in a later statement cannot supply a value in an earlier report.

## 3M pension accounting

The [FY2021 accounting policy note](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/mmm-20211231.htm) describes the retrospective change. The [original 2019](https://www.sec.gov/Archives/edgar/data/66740/000155837020000581/R2.htm), [original 2020](https://www.sec.gov/Archives/edgar/data/66740/000155837021000737/R2.htm) and [FY2021 comparative](https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R3.htm) statements report the following USD millions. Income here means net income attributable to 3M.

| Fiscal year | Original income | Revised income | Original pretax | Revised pretax | Original tax | Revised tax |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2019 | 4,570 | 4,517 | 5,712 | 5,643 | 1,130 | 1,114 |
| 2020 | 5,384 | 5,449 | 6,711 | 6,795 | 1,318 | 1,337 |
| 2021 | — | 5,921 | — | 7,204 | — | 1,285 |

The February 9, 2022 filing presents FY2021 alongside both revised columns. Later annual statements for [FY2022](https://www.sec.gov/Archives/edgar/data/66740/000006674023000014/R3.htm) and [FY2023](https://www.sec.gov/Archives/edgar/data/66740/000006674024000016/R3.htm) confirm the overlapping values. FY2021 growth on the comparable basis is 5,921 ÷ 5,449 − 1, about 8.66%. A comparison with the earlier 5,384 requires withholding growth. The same restriction applies to a growth proxy using net income and depreciation. This rule leaves sales and operating comparisons to their own evidence, including the later [change in business scope](ANNUAL_SCOPE_TRANSITIONS.md).

## Trulieve capital expenditure captions

The [FY2025 statement](https://www.sec.gov/Archives/edgar/data/1754195/000175419526000019/tcnnf-20251231.htm) shows USD 272,821 thousand in operating cash, 44,193 thousand in property and equipment payments and 16,317 thousand in software. The annual PP&E-only free cash flow measure remains 228,628 thousand.

Each 2026 comparative capital expenditure line equals the sum of the two prior interim lines. Amounts below are USD thousands, with payments shown as positive outlays. The rightmost column uses operating cash from the annual statement plus current YTD less the comparative YTD in the same quarterly statement.

| Period | 2025 PP&E | 2025 software | 2025 combined in 2026 | 2026 combined | Prior YTD operating in 2026 | Current YTD operating | Trailing operating |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Mar 2025](https://www.sec.gov/Archives/edgar/data/1754195/000175419525000037/tcnnf-20250331.htm) / [Mar 2026](https://www.sec.gov/Archives/edgar/data/1754195/000175419526000032/tcnnf-20260331.htm) | 16,883 | 3,912 | 20,795 | 13,484 | 51,129 | 55,706 | 277,398 |
| [Jun 2025](https://www.sec.gov/Archives/edgar/data/1754195/000175419525000053/tcnnf-20250630.htm) / [Jun 2026](https://www.sec.gov/Archives/edgar/data/1754195/000175419526000069/tcnnf-20260630.htm) | 28,453 | 8,355 | 36,808 | 34,495 | 137,224 | 108,847 | 244,444 |
| [Sep 2025](https://www.sec.gov/Archives/edgar/data/1754195/000175419525000067/tcnnf-20250930.htm) / [Sep 2026](https://www.sec.gov/Archives/edgar/data/1754195/000175419526000089/tcnnf-20260930.htm) | 40,782 | 12,626 | 53,408 | 63,517 | 213,605 | 183,268 | 242,484 |

March and June originally showed operating cash of 50,736 and 136,831 respectively. The later comparative columns differ by 393 in each case. Keep those releases separate. Withhold trailing PP&E, both interim PP&E-based free cash flow figures and trailing free cash flow where capital expenditure coverage differs. Preserve operating cash only for fully matched receipts. A larger prior interim amount alone cannot establish a change in coverage.

## Checks

The Python tests in `tests/test_revised_pension_basis.py` and `tests/test_payment_scope.py` reproduce these selected statements, wrong amounts, changed dates, invalid receipts, publication boundaries and an independent negative case. They use local extracts and an in-memory database. They do not demonstrate whole-universe parity or a live refresh.
