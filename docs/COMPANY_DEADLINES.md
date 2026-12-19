# Companies House filing deadlines

YEL-INTEL-039 adds company-level accounts and confirmation statement deadlines to Identity. Select a connected register profile for current deadlines or choose Filing deadlines in the existing UK screener for a filtered set. No new request or credential is required. The existing authorized Worker must be released separately for the additional live fields. The public register and filing history links remain available.

For offline use, import an authorized company extract with the existing required columns plus optional `Accounts.NextDueDate` and `ConfStmtNextDueDate`. Supply YYYY-MM-DD or DD/MM/YYYY. The extract date controls the comparison. The register comparison uses the UK date of the profile check. A due date equal to that day is due today. No register overdue flag is invented from CSV dates.

Each row separates the register's explicit overdue flag from calendar days to or past the due date. Missing dates stay unknown. Ceased entities, non-active statuses, conflicting accounts dates, contradictory flags and dates before formation require review. Check the filing history, extensions, exemptions and recent changes at source. These signals cannot establish noncompliance.

The company lookup still requires its existing authorized device and Worker configuration. Only the numeric date strings and boolean flags for these obligations are added to the response. Personal details are excluded. Selected profiles and local CSVs remain in memory and clear on leaving Identity. The UK screener continues to limit its selection to supported private legal forms.

## Developer verification

- `node tests/test_company_deadlines.mjs`, `node tests/test_owner_quotes.mjs` and `node tests/test_uk_screen.cjs` passed, covering UK midnight, profile aliases, legacy responses, missing flags, conflicts, source restrictions, privacy, and extract support.
- With a local SEC fixture on port 9171, `python3 tests/browser_company_deadlines.py http://127.0.0.1:9171/` and `python3 tests/browser_uk_screen.py http://127.0.0.1:9171/` passed at 1280, 1440, 1920, 2560 and 3440 px. `python3 tests/browser_sources.py http://127.0.0.1:9171/` also passed.
- [Rendered synthetic company profile](design/review/company-deadlines.png). The tests intercepted register requests locally. Live validation, independent review and owner release decisions remain outstanding.
