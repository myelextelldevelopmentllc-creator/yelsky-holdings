# Constituent comparisons · private inputs

Open Charts and expand Market breadth and constituent ranks below history. This local cross-section is independent of the selected issuer. Use a reviewed membership snapshot known by the previous session and an authorized USD total return series. Do not upload individual credentials or personal records. No pricing, dividend adjustment, venue calendar or universe is reconstructed.

Use one JSON file, 8 MB maximum. Top-level fields are universe, basis ("total return"), unit ("USD"), membershipKnown, formation, skip, previous, asOf and rows. Dates are YYYY-MM-DD. Each row uses a unique security id, sector, source reference, start and end (exclusive or null). Include the seven named observations below when available, each with date, known and numeric value. See tests/test_constituent_review.cjs for a synthetic file. Incorrect session dates and data known only after asOf are unavailable. Include delisted and departed constituents that were in the prior session. Verify exchange holidays and adjustment histories independently.

| ID | Calculation |
|---|---|
| YEL-TERMINAL-036 | Equal-weight matched returns from priorIndex at previous to endIndex at asOf by sector. Include complete losses. |
| YEL-TERMINAL-045 | Advances, declines and unchanged over matched returns. Report missing members outside this denominator. |
| YEL-QUANT-005 | User-specified formationIndex to skipIndex total return. Rank descending. Confirm lookback and skip dates before interpreting. |
| YEL-QUANT-010 | Trailing 12-month cash dividends per share (trailingCash) divided by positive close on the same split basis. Zero cash differs from missing. |
| YEL-QUANT-011 | Rank positive asOf historical marketCap in ascending order. Define microcap eligibility independently of rank. |

[Chromium synthetic example](design/review/constituent-review.png) · tests/test_constituent_review.cjs · tests/browser_constituent_review.py. Partial developer evidence. Source rights, historical universe, Quant method, calendar and independent validation remain open.
