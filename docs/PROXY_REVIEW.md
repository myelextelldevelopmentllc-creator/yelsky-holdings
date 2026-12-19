# Definitive proxy review

Select a company in Terminal → Investment journal and open Proxy review above the decision form. Choose up to six local SEC complete submission .txt files, 25 MB per file and 50 MB combined. Set Filed through and read the proxies. The current issuer, cutoff and accessions stay visible. Switch topics or filter on a name, role, committee or year.

| ID | Workflow |
|---|---|
| YEL-TERMINAL-003 | Read director and management tables and passages, including nominees, executive roles and principal occupations. |
| YEL-TERMINAL-009 | Compare executive compensation tables across filing dates. Original text retains units and fiscal years. Merged or irregular tables display cells in source order. |
| YEL-TERMINAL-012 | Find governance disclosures about independence, leadership, committees, oversight, conflicts and voting standards. |

Each source must identify the selected CIK, filing date, accession and one primary DEF 14A or DEF 14A/A document. The filing cutoff cannot exceed the published snapshot boundary. SEC-only snapshots exclude same-day filings. Amendments remain separate. Duplicate submissions, wrong issuers and out-of-window batches fail closed. Switching the journal company clears files, results and links. No uploaded markup executes. The journal, server and vault receive no proxy text.

This is a local disclosure reader. It cannot authenticate a supplied file. Table and passage matches are candidates, not an authoritative roster, compensation normalization, election result or governance score. Review the linked SEC index for exact context, inaccessible images, footnotes, unusual layouts and amendments. No UK personal records are retrieved. Real-proxy corpus validation and independent QA remain open.

## Developer checks

- `node tests/test_proxy_review.cjs` passed.
- Build with `python3 tests/browser_financials.py --fixture data/issuer-fixture`, serve the folder locally and run `python3 tests/browser_proxy_review.py http://127.0.0.1:9170/`. Passed at 1280, 1440, 1920, 2560 and 3440 px with the issuer switch, cutoff, duplicates, amendments, compensation, filters and governance. [Synthetic example at 1440 px](design/review/proxy-review.png).
- `PYTHONPATH=. python3 tests/browser_dashboard.py --screenshots data/interface-preview` passed on the branch, including the existing investment journal flow.

No new API, access, approval, merge or deployment.

## Structured fields

Change Disclosure view to Structured fields to see directly labeled fields from aligned, single-header tables. Each result retains the name-column label, original field label, table number, normalized row and column, and its own filing reference. Board fields include director start year, principal occupation and position. Governance fields preserve reported independence and committee cells verbatim. Executive compensation requires an explicit summary compensation context, a named row, fiscal year and supported dollar header. Only explicit USD headers establish USD. A bare dollar sign stays as filed. Values display two decimals without re-scaling or aggregating.

The parser skips ambiguous duplicate columns, irregular widths, merged or nested tables, missing names, unsupported pay units and annotated amounts. It never fills down names, equates nomination with election, resolves identities across years, or combines amendments. Return to source passages to inspect skipped rows. Independent checks against representative filings remain outstanding.

[Structured compensation fields on synthetic filings](design/review/proxy-fields.png)
