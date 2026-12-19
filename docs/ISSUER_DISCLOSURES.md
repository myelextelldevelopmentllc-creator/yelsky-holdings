# Dated issuer disclosures

In Investments choose a company and expand **Issuer disclosures**. Import a permitted JSON extract with one source entity and one analysis. The viewer checks the selected CIK and the dates of supplied evidence. It does not verify foreign codes, reviewers, party identities or the completeness of a filing. Use organization-level data only. The file is held separately from the journal in memory. Changes to issuer and file clear prior results.

## Version rules

Use analysis, ten-digit cik, source identifier entity, documented linkSource and linkKnown (date the link became known), and rows. Up to 3,000 records and 5 MB. Supply dates as YYYY-MM-DD. Each row needs the same entity, stable id, integer sequence starting at 1, unique version per id, replaces (null for the first version), filed, known and source (filing and exact locator). Supply full restatements, never increments. Sort order in the file has no bearing on selection. Each visible replacement must name the prior version and have an equal or later filing date. Gaps, duplicate sequences and conflicting links within a record block display.

Issuer linkage and rows must be known by the selected date, and known cannot precede filed. Historical versions remain visible on request. A cancellation must be an explicit status. Missing amounts use null. Use a three-letter currency and unscaled monetary amounts. Search matches record columns and group columns separately. Totals only use the latest version per record, even in the historical view.

## Analyses

* **Audit fees** (YEL-EQUITY-039). Supply auditor, engagement, start and end of reporting period, currency and four disjoint fee amounts audit, related, tax and other. Use one ID per reconciled engagement and period. Keep audit and non-audit contracts separately identified. The displayed proxy divides tax plus other by all four buckets. Missing amounts or a zero total suppress it. Billing classification requires review. No legal assessment of independence.
* **Funding** (YEL-INTEL-042). Supply kind (Grant or Contract), agency, recipientId, recipient, program, awarded, currency, amount (total disclosed award) and status (Active, Completed or Cancelled). Keep a globally unique record ID per award. Totals group by kind, agency, recipient ID, program, original award year, currency and status. Missing amounts suppress that group's total. Cancelled records remain separate. Amounts do not establish disbursement.
* **Restructuring** (YEL-DEALS-033). Supply action (Merger, Split, Split-merger, Share exchange or Share transfer), counterparty, stage (Proposed, Announced, Approved, Completed or Cancelled), stageDate and terms. The change column compares the reported fields with the previous version. No assumed completion.
* **Capital** (YEL-DEALS-034). Supply instrument, balanceDate, currency, issued, outstanding, trigger and absorption (verbatim loss absorption mechanism). Undisclosed terms can be null. Use a distinct record ID per instrument and balance date. No assumed conversion, exercise or trigger event.

[Desktop synthetic capture](design/review/issuer-disclosures.png). Run `node tests/test_issuer_disclosures.cjs` and `python3 tests/browser_issuer_disclosures.py http://127.0.0.1:8765/` against the local financials fixture. Field rights, Open DART and funding connectors, validated identity mappings, representative filings and independent QA remain open.
