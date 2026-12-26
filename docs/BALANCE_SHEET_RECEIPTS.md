# Comparing annual balance sheets and identifying histories

YEL-TERMINAL-014 through YEL-TERMINAL-017, YEL-CORE-007, YEL-CORE-008 and YEL-CORE-012.

Models uses the same five-column projection for the historical statement and Excel.
The balance check subtracts liabilities and reported equity from total assets.
On SEC reports each line must pass the annual checks, including period, issuer,
accepted concept, units and public cutoff. Combine only amounts from one accession
on one filing day with compatible form metadata. A blank in Excel or dash in
the table preserves a missing input or a disagreement. A zero is a calculated
zero. Nonzero differences can reflect noncontrolling interests and other
components outside the selected tags. Neither outcome certifies a balance sheet.

For U-Haul, compare the [2023 balance sheet](https://www.sec.gov/Archives/edgar/data/4457/000000445723000052/R2.htm)
and [annual report, p. 105](https://www.sec.gov/Archives/edgar/data/4457/000119312523183812/d533820dars.pdf#page=105)
with [the later asset series](https://www.sec.gov/Archives/edgar/data/4457/000095017024066736/R146.htm).
For March 31, 2022 the earlier edition has 17,299,581 in assets, 11,347,089 in
liabilities and 5,952,492 in equity, in thousands of dollars. The later edition
has 17,327,183 in assets. Combining that revision with the earlier figures
would create an unsupported $27.602 million difference. Retain the links to
each original figure. Do not force agreement or fill missing data from a later year.

## Legacy SEC reports

Published per-issuer files historically carried a shared snapshot and cutoff,
without an issuer ID on the response. The shared reader checks the expected
same-origin path, snapshot and day, then requires a matching latest fiscal
end and at least one matching observation in the issuer summary, including field,
amount, tag, accession and filing date. Reject a later period hidden behind the
latest period. An empty history can accompany an empty summary. A filing-agent
prefix alone cannot identify a company. This cross-check detects accidental
packet swaps. It cannot authenticate historical bytes or reconstruct missing
per-line provenance. New publications must continue to require the declared
issuer ID. Do not relax a modern report to accept a legacy response.

Reproduce on loopback with the generated two-issuer test report or append
`--archive-dec25` for the December 25 archived public data with this checkout's
UI. The latter deliberately exercises a different input format. Do not replace
an archived manifest or publish the historical replay.

```sh
node --test tests/test_balance_sheet_receipts.cjs tests/test_legacy_packet_pairing.cjs
python3 tests/browser_balance_sheet_receipts.py http://127.0.0.1:8765/
python3 tests/browser_legacy_packet_pairing.py http://127.0.0.1:8765/
```
