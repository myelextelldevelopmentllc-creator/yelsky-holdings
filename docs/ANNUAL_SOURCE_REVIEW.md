# Annual statement evidence

YEL-CORE-006, YEL-CORE-007, YEL-CORE-008, YEL-CORE-012, YEL-TERMINAL-014 and YEL-TERMINAL-016–021

## What the SEC issuer report proves

The reader checks an already selected annual line against the exact retained issuer, accession, filed date, fiscal year end, tag, US GAAP taxonomy, USD unit and amount. It distinguishes duration measures from balance-sheet instants. A reporting agent may own the accession prefix. The issuer CIK controls the archive directory. Filings are eligible on the day after their filing date. An amended filing has its own accession.

Identical observations in several frames count once. A conflicting form, start, filing date or amount for a retained annual observation withholds the affected line. A year-to-date or quarterly amount at the same year end has a different duration. The producer preserves the importer’s annual window of 330–380 elapsed days. Like-for-like comparisons and derived cash flow require 350–380 inclusive days. Disputed cash flow also invalidates the trailing calculation. A saved screening run remains in the original database. When an observation is disputed the report withholds a stored result that used a component it can no longer reproduce. Affected factors are removed from fresh weighting. Rebuild the full peer distribution for a new run.

Open **Models**, select the issuer and open **Annual statements**. Each accepted line shows the fiscal period, filed date, tag, accession link and form when available. The formatted workbook’s **Sources and notes** sheet preserves the original six columns and adds fiscal starts, form, unit, taxonomy, issuer and available processing evidence. The number in the statement table is in USD. The corresponding workbook statement is in USD millions. Signed PP&E payments remain reported amounts. A negative or unmatched payment cannot produce a free cash flow figure.

Only a dated, unambiguous SEC Companyfacts response or identified member of the bulk archive is eligible for processing metadata. A member digest covers the member bytes. The recorded UTC time can reflect archive extraction or direct retrieval. It cannot prove first publication or historical knowledge. Metadata is omitted for an unknown origin, an incompatible issuer, an ambiguous member, a timestamp before filing or a local import. Raw paths, request credentials and private imports do not belong in a public report. Earlier source packages without these fields remain readable with the supplied evidence only. Their missing fields are never fabricated.

## Reproducible financial checks

Amounts in this table are millions of US dollars. Free cash flow is the analyst calculation of operating cash less the magnitude of the reported PP&E payment. It is distinct from forecast cash available to all capital providers.

| Issuer | Fiscal interval | Filed | Sales | Net income | Assets | Operating cash | PP&E paid | Free cash flow |
|---|---|---|---:|---:|---:|---:|---:|---:|
| [Microsoft](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm) | 2025-07-01 through 2026-06-30 | [2026-07-29](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm) | 331,839 | 133,749 | 758,376 | 182,935 | 115,948 | 66,987 |
| [Apple](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm) | 2025-09-28 through 2026-09-26 | [2026-11-03](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm) | 478,834 | 132,175 | 404,548 | 145,097 | 9,041 | 136,056 |

The annual accession is independent of any later interim statements and outstanding-share cover page. The December 25, 2026 archived report supports independent readback on those two issuers. Rebuilding from primary Companyfacts members is a separate verification step. These controls do not establish non-USD, IFRS, entire-universe or production acceptance.

The Python tests in `tests/test_annual_source_review.py` exercise the publication boundary with disposable records. `tests/test_annual_binding.cjs` exercises the model and source sheet. `tests/browser_annual_binding.py` checks a generated local report. Add `--archive-dec25` only with the matching original archive data and the candidate interface. Verify the downloaded Excel files as well as the displayed evidence. Use `python -m scripts.audits.issuer_evidence` on a complete generated report to check for inconsistent source fields.
