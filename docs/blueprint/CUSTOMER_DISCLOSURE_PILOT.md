# Customer disclosure pilot — Cummins / PACCAR

Scope: existing YEL-EXPOSURE-005 (relationship evidence), YEL-EXPOSURE-006 (revenue dependency), and YEL-EXPOSURE-017 (historical snapshots). No new feature ID or completion claim.

## Evidence and direction
- [Cummins FY2025 10-K](https://www.sec.gov/Archives/edgar/data/26172/000002617226000009/cmi-20251231.htm), Item 1 customer discussion and financial statement segment disclosures: Cummins identifies PACCAR as its largest customer and describes long-term supply agreements for engines and related systems.
- The filing reports FY2025 worldwide sales to PACCAR of approximately $4.4 billion, representing 13% of Cummins consolidated net sales. This is a rounded, historical supplier-side revenue share, not PACCAR's procurement share, a contract volume, or a current estimate.
- [Filing index](https://www.sec.gov/Archives/edgar/data/26172/000002617226000009/0000026172-26-000009-index.htm): accepted February 10, 2026, at 15:11:40 Eastern (20:11:40 UTC).
- [PACCAR SEC filing index](https://www.sec.gov/Archives/edgar/data/75362/000119312526248231/0001193125-26-248231-index.htm) independently establishes the issuer CIK 0000075362. Cummins CIK is 0000026172. Issuer-level consolidated disclosure is not an identification of individual contracting subsidiaries.

## Review
Load [the candidate file](examples/cummins-customer-candidates.json) into the Exposure review workspace. For Cummins the outgoing supplies edge identifies a customer; for PACCAR the incoming edge identifies a supplier. Confirm only after checking the cited filing and issuer identities. Export a reviewed ledger and import only into a disposable private SQLite database first. Raw candidates cannot create edges. No real confirmation is bundled.

The exact start and end of this relationship are not disclosed in this evidence, so both effective dates remain unknown. The generic weight stays null: the FY2025 revenue percentage has a specific period and denominator and must not silently become a timeless edge weight. The disclosure proves neither continuing sales at later dates nor current contract status. A structured revenue-share series requires separate period-aware modeling and acceptance tests.

## Validation
Regression tests check rejection of a raw candidate file and outgoing/incoming direction, cutoff and idempotency using fictional counterparties. Full CI is the release gate. No provider activation, automated SEC request, paid access, or production changes.
