# Public procurement and organization filings

YEL-INTEL-049, YEL-INTEL-016 and YEL-EQUITY-025 use analysis `Procurement`. Each agency and reference has one version chain per kind. A Notice requires a six-digit naics string, deadline or null, analyst relevance and status (Open, Closed, Cancelled, Archived). Changes identify revised status, NAICS or deadline. A passed date prompts verification. Check time zone and bidding terms with the source. Relevance does not imply an award. A Contract requires awarded date, recipientId, program, currency, full amount or null, and status (Active, Completed, Cancelled). Revision equals the change in full reported total, never an assumed payment.

YEL-INTEL-017, YEL-EQUITY-026 and YEL-INTEL-018 use `Public affairs`. Provide kind (Lobbying or Committee aggregate), organizationId, authority, topic, start, end, currency and amount or null. Committee records require aggregate true. Use organization-level amounts only. The tool compares matched filing revisions. It avoids combining overlapping periods, donors, recipients and lobbying registers.

## Evidence and limits

In the Investment journal select the matching issuer and open Issuer disclosures. Use the [base extract](ISSUER_DISCLOSURES.md) with permitted and publicOnly both true. Use public disclosures with permission for local analysis. Exclude private data. Use YYYY-MM-DD dates, explicit nulls, stable record IDs and complete version chains. The declared entity link must already be known on each receipt date. The cutoff includes that day. Sources, public status, mapping and processing rights require independent verification. The app does not retrieve these feeds or submit transactions.

Run `node tests/test_public_awards.cjs` and `python3 tests/browser_public_awards.py http://127.0.0.1:PORT/` against the browser_financials loopback fixture. The optional second argument saves the [synthetic desktop capture](design/review/public-awards.png). All IDs remain partial pending source review, coverage, QA and owner release.
