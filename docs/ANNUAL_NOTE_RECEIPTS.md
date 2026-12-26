# Annual debt and compensation notes

Open **Models**, choose an issuer, then open **Extended research → Annual notes · SEC filings**. Set **Filed before** to the first day after the last eligible filing. The report date is the latest allowed cutoff. A filing on the selected day stays out, including its comparative columns. The SEC index gives a separate acceptance timestamp. The report makes no claim about when a user learned the information.

**Debt maturities** reconciles principal to the amount on the balance sheet. **Stock compensation** shows reported expense, related income tax benefit and changes in awards. **Download debt and compensation CSV** includes both subjects, the two cutoffs, units, fiscal periods and source links. It covers every eligible edition in the panel. A repeated figure in a later filing or a second source is another observation of the same amount.

## Original reports

| Issuer | Fiscal end | SEC acceptance as shown on the filing index | First eligible cutoff | Original notes |
| --- | --- | --- | --- | --- |
| Microsoft · 0000789019 | 2026-06-30 | [2026-07-29 16:08:01](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm) | 2026-07-30 | [10-K · Notes 10 and 17](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) |
| Apple · 0000320193 | 2026-09-26 | [2026-11-03 08:05:15](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm) | 2026-11-04 | [10-K · Notes 10 and 12](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm) |

The two reports supply the separate USD millions tables in `annual_disclosures`. The reader checks the issuer, original accession, filing date, form, fiscal end, document name, units and reported values before showing the additional terms. The 2025 columns agree with the principal, compensation and tax benefits in the [Microsoft FY2025 filing](https://www.sec.gov/Archives/edgar/data/789019/000095017025100235/msft-20250630.htm) and [Apple FY2025 filing](https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm). Each comparison keeps the date of the form that contains it.

### Principal and book debt

Amounts below are USD millions. The schedules run from FY2027 through FY2031, then thereafter. Both cover senior unsecured debt. Microsoft pays interest semiannually except on euro debt, which pays annually. Apple reports fixed rates from 0.500% through 4.850% on the notes, with interest paid in arrears. Its term debt table excludes commercial paper.

| Issuer | Six principal amounts | Face value and signed adjustments | Current plus noncurrent |
| --- | --- | --- | --- |
| Microsoft | 9,250 · 0 · 2,001 · 0 · 500 · 34,385 | 46,136 − 1,081 − 11 − 4,750 = 40,294 | 9,227 + 31,067 = 40,294 |
| Apple | 9,991 · 9,300 · 5,175 · 4,956 · 3,750 · 45,506 | 78,678 − 277 − 287 = 78,114 | 9,906 + 68,208 = 78,114 |

The first adjustment covers premiums or discounts and issuance costs. The second covers hedge fair value adjustments. Microsoft also reports a premium on a debt exchange. The first principal bucket exceeds current book debt by 23 for Microsoft and 85 for Apple. The screen shows current balances as positive amounts. It keeps the issuers’ Level 2 fair value estimates in USD billions separate from contractual principal and carrying value. The amounts exclude future interest.

### Expense, benefits and award movements

The benefit column keeps the original sign. Subtract the absolute benefit once to reproduce the last column in USD millions. This arithmetic does not measure cash tax savings or an effective tax rate.

| Issuer | Fiscal year | Expense | Benefit as filed | Expense less benefit |
| --- | --- | ---: | ---: | ---: |
| Microsoft | 2026 | 12,405 | 2,089 | 10,316 |
| Microsoft | 2025 | 11,974 | 2,027 | 9,947 |
| Microsoft | 2024 | 10,734 | 1,826 | 8,908 |
| Apple | 2026 | 13,789 | −3,917 | 9,872 |
| Apple | 2025 | 12,863 | −3,602 | 9,261 |
| Apple | 2024 | 11,688 | −3,350 | 8,338 |

- Microsoft’s nonvested stock awards moved from 82 million shares to 78 million during July 1, 2025 through June 30, 2026. Grants added 41 million, vesting removed 35 million and forfeitures removed 10 million. The grants already include performance awards and adjustments. The company expected to recognize USD 24.8 billion in unrecognized costs over a weighted average of three years.
- Apple reported restricted stock units in **thousands** for September 28, 2025 through September 26, 2026. The reconciliation is 151,574 + 75,538 − 73,529 − 11,178 = 142,405. The company expected to recognize USD 24.1 billion over a weighted average of 2.6 years.

Grant-date fair values are weighted averages in USD per award. The movement table cannot establish diluted shares, issuance proceeds or the value of shares outstanding. Unrecognized costs and expected periods are dated management estimates.

## Filing versions and gaps

The separate **by filing** views require retained `annual_notes` and a matching issuer history. They show SEC Companyfacts amounts in **USD**. Each expense needs a reported annual start. Each maturity bucket is an instant observation. A zero stays zero. Missing buckets remain blank in CSV and prevent a total. No row borrows a bucket from another filing.

The reader checks conflicting dates and forms before filtering by cutoff. A repeated accession and fiscal end cannot win by arrival order. A new 10-K/A with a separate accession remains a separate observation. Expense comparisons require the same dates. Principal comparisons use overlapping buckets at the same fiscal end. A changed value warrants review and does not prove a restatement. An invalid expense can leave a supported debt schedule intact, and the reverse also applies. The reader never applies a supplemental amendment to the original table.

The December 25 archive lacks both the original tables and supplemental note records. Its ordinary annual figures cannot populate these views. The controlled browser fixture runs the publisher with the reported values above and adds synthetic amendment conflicts in memory. It tests a separate sparse amendment and does not assert that either issuer filed those amendments. The fixture does not certify live Companyfacts coverage.

## Local verification

From the repository root, run `node --test tests/test_filing_notes.cjs tests/test_annual_note_receipts.cjs` for receipt and export checks. Run `PYTHONPATH=.:tests python -B tests/browser_annual_note_receipts.py` for seven viewport widths on loopback. To also verify the absence of inferred notes, append the loopback URL for the December 25 archive with the current application scripts.

This review contributes to YEL-CORE-008, YEL-CORE-009, YEL-CORE-010, YEL-CORE-012, YEL-TERMINAL-023, YEL-TERMINAL-026, YEL-TERMINAL-028 and YEL-TERMINAL-029.
