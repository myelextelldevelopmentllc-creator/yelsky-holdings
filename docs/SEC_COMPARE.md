# Compare SEC disclosure text

Open Models → select issuer → Extended research → SEC filing comparison. Select one to eight EDGAR complete submission text files for the same issuer. Each file is limited to 25 MB, with 50 MB total. This runs locally, including when the FMP page has no data. Files stay out of exports and browser persistence. Original filings remain authoritative.

| ID | Evidence | Remaining review |
|---|---|---|
| YEL-INTEL-015 | Compare normalized lines across adjacent matching form families and sections, including amendments. Open dated SEC indexes. | Line moves cancel out. Same-day versions require manual ordering. Check heading variations and compare periods manually. |
| YEL-TERMINAL-008 | Item 1A in annual and quarterly reports | Check omitted headings, incorporation by reference and amendment scope. |
| YEL-INTEL-014 | 10-K item 3 and 10-Q legal proceedings item 1 | No case docket or ruling inference. |
| YEL-TERMINAL-010 | Dated items 9 and 4.01 plus annual DEI firm IDs, names and locations | Partial. Resolve appointments, resignations, aliases and engagement history against original reports. |
| YEL-INTEL-010 | 8-K item 5.02 | Partial. May include compensation matters alone. Verify named parties, office and effective date. |
| YEL-INTEL-012 | 8-K item 1.03 | Partial. Verify affected entity, receivership or bankruptcy and court dates. |

This is a local text reader with heading heuristics. It validates issuer, filing date, report date and primary form against the selected context. It cannot authenticate local inputs or supply a complete issuer history. The longest supported matching block is shown with candidate count and normalized line position. Check the source before using any result. A missing block interrupts the comparison. Titles alone do not establish events. The #251 queue remains independent.

## Developer verification

- `node tests/test_sec_compare.cjs` passed, including mismatched CIK, cutoff, amendments, exhibit exclusion, primary sequence, duplicate headings and repeated lines.
- `python3 tests/browser_financials.py --fixture data/issuer-fixture`, serve over loopback, then `python3 tests/browser_sec_compare.py http://127.0.0.1:9152/` passed at 1280, 1440, 1920, 2560 and 3440 px. [Synthetic 1440 px example](design/review/sec-compare.png).
- Independent QA and a broader real submission corpus remain outstanding. No release decision.

## Annual XBRL notes

The same submission selector supports a separate Annual XBRL notes action. This requires a 10-K or 10-K/A primary inline document that parses as XML, within the existing decision cutoff. Keep submissions separate when checking amendments. No inferred adjustments, consolidation of multiple filings, or changes to the core accounting pipelines.

| ID | Supported evidence |
|---|---|
| YEL-TERMINAL-005 | Business segments on StatementBusinessSegmentsAxis with member detail and consolidated residual. |
| YEL-TERMINAL-006 | Geographic revenue on StatementGeographicalAxis. Separate reconciliation for each concept and fiscal window. |
| YEL-TERMINAL-026 | Instant consolidated long-term debt principal maturity buckets, next twelve months through after year five. Does not imply full debt coverage. |
| YEL-TERMINAL-028 | Annual consolidated ShareBasedCompensation. Award-type breakdowns and roll-forwards remain outside this scope. |

Only matched issuer contexts, USD measures, period-end instants or 350–380 day periods and supported standard concepts are considered. Unsupported axes, compound units, typed dimensions, scenarios, nil, continuations, nested markup and unknown number formats are excluded. The primary XML is limited to 12 million characters and 180,000 elements. DTDs, entity declarations and stylesheet instructions are rejected. Values are scaled USD. Context IDs and the accession identify the underlying facts. Review overlaps, eliminations, custom tags, omitted facts and rounding in the source. A zero residual alone cannot establish full coverage.

`python3 tests/browser_sec_notes.py http://127.0.0.1:9152/` passed at 1280, 1440, 1920, 2560 and 3440 px. It checks both bridges, missing totals, conflicting facts, non-USD, time contexts, unsupported dimensions, identifier scheme, DTD rejection and filing cutoff. The text comparison and Node tests were rerun successfully. [Synthetic annual notes](design/review/sec-notes.png). Real-filing corpus checks and independent QA remain open.


## Auditor history · YEL-TERMINAL-010

Choose **Auditor history** for one to eight 10-K or 10-K/A complete submissions. The primary document must contain XML-compatible inline XBRL. The table displays each supplied period, filing day, SEC index and reported context. Read the filing sections separately to check Item 9 or an 8-K Item 4.01.

The reader uses the [SEC EDGAR XBRL Guide, §3.1.16](https://www.sec.gov/files/edgar/filer-information/specifications/xbrl-guide.pdf#page=40). It requires the DEI AuditorName, AuditorLocation and AuditorFirmId in the same consolidated, issuer-matched annual duration ending on the reported date. Only direct nonNumeric text under a recognized DEI namespace is supported. Context splits, conflicting values, incomplete triples and unsupported transforms are withheld. The annual duration window is 350–380 days. Short transition years, non-XML documents and other jurisdictions need separate evidence.

Only contiguous periods filed in chronological order are compared. A revised period leaves both versions visible and breaks the comparison. Treat the PCAOB ID as reported. An unchanged ID with a different name or office is marked separately. A difference across fiscal years cannot establish an appointment, termination or length of engagement. No automatic PCAOB lookup, download, upload or storage.

The identity test uses three values from the [SEC audit information table for CIK 64040, period ending December 31, 2025](https://www.sec.gov/Archives/edgar/data/64040/000006404026000013/R2.htm). The duration context and sequence tests are synthetic. Browser tests exercise synthetic complete submissions including wrong issuers, foreign namespaces, revisions, conflicts, gaps and filing day cutoffs. Full real-submission coverage and independent review remain open.

Run `node tests/test_auditor_history.cjs` and `python3 tests/browser_auditor_history.py http://127.0.0.1:8765/` using the local financials fixture.
