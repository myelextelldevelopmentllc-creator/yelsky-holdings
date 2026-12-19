# Compare SEC disclosure text

Open Models → select issuer → Extended research → SEC filing comparison. Select one to eight EDGAR complete submission text files for the same issuer. Each file is limited to 25 MB, with 50 MB total. This runs locally, including when the FMP page has no data. Files stay out of exports and browser persistence. Original filings remain authoritative.

| ID | Evidence | Remaining review |
|---|---|---|
| YEL-INTEL-015 | Compare normalized lines across adjacent matching form families and sections, including amendments. Open dated SEC indexes. | Line moves cancel out. Same-day versions require manual ordering. Check heading variations and compare periods manually. |
| YEL-TERMINAL-008 | Item 1A in annual and quarterly reports | Check omitted headings, incorporation by reference and amendment scope. |
| YEL-INTEL-014 | 10-K item 3 and 10-Q legal proceedings item 1 | No case docket or ruling inference. |
| YEL-TERMINAL-010 | Dated auditor items 9 and 4.01 | Partial. Reconcile firm identity, effective dates and engagement history. |
| YEL-INTEL-010 | 8-K item 5.02 | Partial. May include compensation matters alone. Verify named parties, office and effective date. |
| YEL-INTEL-012 | 8-K item 1.03 | Partial. Verify affected entity, receivership or bankruptcy and court dates. |

This is a local text reader with heading heuristics. It validates issuer, filing date, report date and primary form against the selected context. It cannot authenticate local inputs or supply a complete issuer history. The longest supported matching block is shown with candidate count and normalized line position. Check the source before using any result. A missing block interrupts the comparison. Titles alone do not establish events. The #251 queue remains independent.

## Developer verification

- `node tests/test_sec_compare.cjs` passed, including mismatched CIK, cutoff, amendments, exhibit exclusion, primary sequence, duplicate headings and repeated lines.
- `python3 tests/browser_financials.py --fixture data/issuer-fixture`, serve over loopback, then `python3 tests/browser_sec_compare.py http://127.0.0.1:9152/` passed at 1280, 1440, 1920, 2560 and 3440 px. [Synthetic 1440 px example](design/review/sec-compare.png).
- Independent QA and a broader real submission corpus remain outstanding. No release decision.
