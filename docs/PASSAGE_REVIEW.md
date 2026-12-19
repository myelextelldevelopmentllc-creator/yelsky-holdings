# Dated disclosure review

Models → Open model → Extended research → SEC filing comparison. Choose up to eight local complete EDGAR submission text files for the selected CIK. Use Filed through, then Review events and covenants. The existing SEC reader checks issuer, filing and period dates, accession, primary document and form. Text is inert. Amendments remain separate. A normalized line number is a local locator. Verify every lead in the linked filing index and surrounding text.

| ID | Behavior and limits |
|---|---|
| YEL-INTEL-007 | Identifies a bounded vocabulary of positive, negative and mixed wording. Conditional and negative constructions are separately marked. The matched phrase is visible. This is a line-level lexical control, without issuer-level sentiment or investment inference. |
| YEL-INTEL-011 | Workforce phrases and explicit counts. A disclosure can describe other parties or a conditional risk. No attribution beyond the filing CIK. |
| YEL-INTEL-013 | A named regulator and proceeding term must co-occur. Withdrawals require manual review. No legal finding or external docket coverage. |
| YEL-DEALS-026 | Primary and EX-10 text candidates with section, line, sequence, comparison phrase and possible exceptions. No automatic covenant compliance test. Adjacent provisos, definitions and later amendments require review. |

Effective dates require explicit wording. A missing date stays unknown. Review labels remain in memory until the file, date, issuer or analysis changes. Test cases verify ten labeled phrases, an amended submission, exhibit separation, cutoffs, citation and clearing. Representative filings and independent precision/recall validation remain outstanding.

[Chromium fixture](design/review/passage-review.png) · tests/test_passage_review.cjs · tests/browser_passage_review.py

### Follow-up worksheet

Explicit effective dates can also use a full English month, day and year. Multiple recognized effective dates in one line leave the date unknown. Each hit carries up to two following lines (first 1,200 characters each), stopping before a recognized section boundary. Check possible thresholds or exception language there as well. This bounded window can include unrelated wording or miss later provisos.

For a relevant line, open Record source findings. Enter the party as documented, corroborate or clear the date, record the finding or term and its limitations, and choose the relationship to prior disclosure. An amendment cannot be marked original. Recorded fields appear beside the filing and normalized source locator. This worksheet is analyst input, without automatic party resolution, durable storage or independent verification. Changing the label away from relevant removes the recorded entry. Changing the file or date, leaving the issuer or rerunning the analysis clears this result.
