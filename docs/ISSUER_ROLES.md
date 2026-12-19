# Dated professional roles and workforce

YEL-EQUITY-015, YEL-EQUITY-016, YEL-EQUITY-020, YEL-EQUITY-021, YEL-EQUITY-022 and YEL-EQUITY-033 use analysis `Appointments`. Supply partyId, public party label in party, organization ID, mandate, verified true, start, confirmedThrough, end (null or confirmedThrough), committee (null outside a board) and role. Use Director, Executive, Auditor, Legal advisor, Financial advisor or Lender. An external Director requires linkEvidence. The overlap table joins identical public IDs to the selected company and intersects the two confirmed intervals, including endpoints. A shared name or unconfirmed future tenure never establishes an overlap.

YEL-EQUITY-017 uses `Workforce`. Supply period, scope, geography, basis (Headcount or FTE), status (Reported, Suppressed or Unavailable) and count. Only FTE accepts fractions. Withheld observations require null. Revisions compare full versions of the same period and population.

## Evidence and limits

In the Investment journal select the matching issuer and open Issuer disclosures. Use the [base extract](ISSUER_DISCLOSURES.md) with permitted and publicOnly both true. Use public disclosures with permission for local analysis. Exclude private data. Use YYYY-MM-DD dates, explicit nulls, stable record IDs and complete version chains. The declared entity link must already be known on each receipt date. The cutoff includes that day. Sources, public status, mapping and processing rights require independent verification. The app does not retrieve these feeds or submit transactions.

Run `node tests/test_issuer_roles.cjs` and `python3 tests/browser_issuer_roles.py http://127.0.0.1:PORT/` against the browser_financials loopback fixture. The optional second argument saves the [synthetic desktop capture](design/review/issuer-roles.png). All IDs remain partial pending source review, coverage, QA and owner release.
