# Open DART initial capability audit

Checked 2026-11-27 against the official Korean six-family developer catalog and English developer guide. Main baseline 445 features, 212 sources/access records, 55 credential/contact references. Owner reports DART_API_KEY configured. Existing credential reused. 85 catalog rows counted (language/JSON/XML representations not additional operations); 2026 compensation schema versions counted separately. No full leaf-schema or live entitlement claim. No permanent IDs allocated before approval.

## Disclosure information (4)
[Official catalog](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS001)
1. Disclosure search
2. Company profile
3. Original filing document
4. Corporate code master

## Periodic reports (30)
[Official catalog](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS002)
1. Share counts
2. Treasury share acquisitions/disposals
3. Dividends
4. Capital increases/reductions
5. Debt issuance history
6. Commercial paper balances
7. Short-term bond balances
8. Corporate bond balances
9. Hybrid capital balances
10. Contingent capital balances
11. Public offering proceeds
12. Private placement proceeds
13. Auditor and opinion
14. Audit service contracts
15. Non-audit service contracts
16. Outside directors and changes
17. Largest shareholder
18. Largest shareholder changes
19. Minority shareholders
20. Executives
21. Employees
22. Unregistered executive pay
23. Approved aggregate director/auditor pay
24. Paid aggregate director/auditor pay
25. Director/auditor pay by type
26. Individual director/auditor pay legacy
27. Individual director/auditor pay v2
28. Top five individual pay legacy
29. Top five individual pay v2
30. Investments in other corporations

## Financial information (7)
[Official catalog](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS003)
1. Single-company key accounts
2. Multi-company key accounts
3. Original XBRL
4. Single-company full statements
5. Taxonomy statement formats
6. Single-company ratios
7. Multi-company ratios

## Ownership (2)
[Official catalog](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS004)
1. Significant holding reports
2. Executive and major shareholder ownership

## Major matters (36)
[Official catalog](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS005)
1. Other asset transactions and put-back options
2. Default occurrence
3. Business suspension
4. Rehabilitation application
5. Dissolution cause
6. Paid capital increase
7. Bonus capital increase
8. Combined paid/bonus increase
9. Capital reduction
10. Creditor-bank administration commencement
11. Lawsuit filing
12. Foreign listing decision
13. Foreign delisting decision
14. Foreign listing
15. Foreign delisting
16. Convertible bond issuance
17. Bond with warrants issuance
18. Exchangeable bond issuance
19. Creditor-bank administration cessation
20. Bail-in contingent capital issuance
21. Treasury stock acquisition
22. Treasury stock disposal
23. Treasury acquisition trust initiation
24. Treasury acquisition trust termination
25. Business acquisition
26. Business disposal
27. Tangible asset acquisition
28. Tangible asset disposal
29. Other company equity acquisition
30. Other company equity disposal
31. Equity-linked bond acquisition
32. Equity-linked bond disposal
33. Merger
34. Split
35. Split-merger
36. Share exchange/transfer

## Securities registration (6)
[Official catalog](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS006)
1. Equity
2. Debt
3. Depositary receipts
4. Merger
5. Comprehensive share exchange/transfer
6. Split

## Access and source boundaries
[English developer guide](https://engopendart.fss.or.kr/guide/main.do?apiGrpCd=DE001), [terms](https://engopendart.fss.or.kr/intro/terms.do), [Korean terms](https://opendart.fss.or.kr/intro/terms.do), [original financial data and bulk downloads](https://opendart.fss.or.kr/disclosureinfo/fnltt/xbrl/main.do). Free registered read-only GET access, key via crtfc_key query parameter (server-only, never log URLs). Key tied to account, do not share or bypass IP controls. Error 020 commonly at 20,000 requests but actual configured quota can differ; no assumed daily entitlement. 021 batch ceiling 100 companies; disclosure search without corp_code max three months; list pages and date windows, preserve corrections (last_reprt_at=N). Application status 000 means success; 013 no data; 014 missing file; stop on auth/IP/quota/maintenance errors, no retries or paid access. 901 key unusable after account personal-information retention expiry; actual expiry unknown. Korean /api and English /engapi are separate representations; English coverage and version differences not assumed equivalent. Full financial accounts typically since 2015; ratios since 2022, subject to eligible filers and submitted XBRL. Distinguish CFS/OFS, current/cumulative quarters, filing numbers, source currency/units, revisions; do not replace internally calculated ratios with provider values. Legacy individual compensation endpoints through April 2026 filings, v2 May onward. Filing list also indexes fund, securitization, exchange and competition disclosures; no structured full coverage claim. Bulk financial and notes downloads separately assess access/rights. No prices, exchange order books or trading API. FSS terms incorporate copyright/public data/privacy laws; no blanket third-party filing redistribution, raw republishing, external AI or personal-data entitlement; use source evidence and field-specific gates. No home addresses, individual risk scores or private personal details. No production activation or substantial app coding.

## Sample plan
Bounded English host probe: company profile, corporate-code ZIP (container only), date-scoped disclosure search, financial statements, multi-company accounts, dividend, financial ratios, significant holdings. Only sample shapes; no full entitlement. Korean-host parity, 85 leaf schemas and bulk files remain pending. Feature proposals separately owner-approved; reuse existing IDs for standard financials and disclosures, propose distinct debt maturity ladder, proceeds tracking, audit independence, capital actions, restructuring and ownership analytics.

## Open DART owner-approved scope and evidence
Owner approved all 45 Open DART capabilities on 2026-11-27 ET: four new permanent IDs and 41 extensions; 449 features, 214 source/access records, 55 distinct credential/contact references. [Approved specifications](OPEN_DART_APPROVED_CAPABILITIES.md) and [proposal map](OPEN_DART_APPROVED_PROPOSAL_MAP.csv). Existing DART_API_KEY reused; two bulk-download candidate source rows added. Independently inspected run 45944282686: eight HTTP 200 responses, seven JSON application status 000 and corporate-code ZIP container passed. Full leaf schemas, Korean-host parity, bulk access and contents unverified. No substantial application coding, paid access or deployment. [Live verification](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45944282686); job 140325310720. Insider-plan D005 is a filing-list category, not a separate structured API.
