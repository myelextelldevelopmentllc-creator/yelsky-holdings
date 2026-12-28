# Check an archived annual cash release

Run `python3 -m scripts.audits.annual_cash_replay /path/to/unpacked/site` on an authorized SEC Graphite archive. Use the directory containing index.html and refresh.json. The tool reads the directory without modifying it. It makes no requests and writes only aggregate counts to standard output. Run the separate strict `scripts.audits.issuer_evidence` audit as well.

This diagnostic covers the annual cash component of YEL-TERMINAL-016/020, retention and validation in YEL-CORE-010/012, and the annual cash column in the YEL-UI-014 site export. It compares one history per CIK with every listing and its raw CSV row. Multiple listings of one issuer count once in the fiscal-period totals and separately in the export count.

## Interpreting results

* An invalid report envelope, row or arithmetic relationship stops the check. A missing file, duplicate key, mismatched edition or invalid filing cannot become a valid observation by suppressing a derived number.
* An absent result and an explicitly withheld result have separate counts. The check neither fills missing amounts nor treats them as zero.
* Each reported free cash flow amount must equal operating cash less capital payments. The diagnostic applies the candidate's publication rules on the archive date, retaining the original evidence. It records a negative capital payment first, a different accession or filing date second, missing fiscal start evidence third and other rejected pairs separately.
* If the strict audit rejects a published derivation, the diagnostic validates the other fields using an in-memory copy with only that derivation withheld. This permits counting additional affected periods. It never changes the source observation, saved screen, public export or strict audit result.
* Exit 1 with a summary means at least one published value needs new evidence or a rebuild. Absence of duration evidence alone cannot establish an incorrect amount. A clean exit covers only the checks here. It grants no permission or release acceptance.
* The operating model and screen counts flag rows for review where the current model or a five-year consistency component overlaps an affected period. They do not establish the size of any downstream change. Recalculate dated cohorts and export the complete result from a new source build.

## Historical comparison

The December 25 and 26, 2026 archives have the same SEC snapshot, `ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74`. Each has 4,464 issuers, 5,804 listings and 22,391 issuer periods. The replay withholds 406 pairs from different filing receipts, five negative payments and 15,333 amounts without sufficient duration evidence. Another 6,647 periods have no result. None of the missing fiscal starts can be inferred from the year end. Obtain an authorized Companyfacts build with the actual dates, then check the source tags, amounts, accessions, table values, exports and recalculated screens independently.

Reproduce the generated-report and malformed-input controls from the repository root with `python3 -m unittest discover -s tests -p 'test_annual_cash_replay.py' -v`.
