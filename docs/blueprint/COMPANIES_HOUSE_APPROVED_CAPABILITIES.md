# Companies House owner-approved specifications

Owner approved all 36 Companies House capabilities on 2026-11-26 ET: five new permanent IDs, 31 existing/new-ID scope extensions; 441 features, 210 source/access rows, 55 distinct credential/contact references. [Approved specifications](COMPANIES_HOUSE_APPROVED_CAPABILITIES.md) and [proposal map](COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv). REST run 45939207721: nine HTTP 200 responses incl document metadata; one PSC statements sample HTTP 404. Owner reports both keys configured; streaming companies connection authenticated; other feeds and event handling unverified. No substantial application coding, deployment or paid access.

## Approved capabilities and dispositions
1. Private Markets Intelligence — YEL-UI-029 (New)
2. Corporate Charges Explorer — YEL-DEALS-030 (New)
3. Corporate Compliance Monitor — YEL-INTEL-039 (New)
4. Business Formation Monitor — YEL-MACRO-061 (New)
5. Director Disqualification Monitor — YEL-TERMINAL-012 (Extend)
6. Private Company Screener — YEL-QUANT-026 (New)
7. Corporate Insolvency Explorer — YEL-INTEL-012 (Extend)
8. Corporate Control Transparency Monitor — YEL-EQUITY-034 (Extend)
9. Corporate Registration Risk Indicators — YEL-INTEL-009 (Extend)
10. Private company financial statements — YEL-TERMINAL-014 (Extend)
11. Beneficial ownership graph — YEL-EQUITY-034 (Extend)
12. Historical corporate control — YEL-EQUITY-034 (Extend)
13. Director appointments and resignations — YEL-INTEL-010 (Extend)
14. Common directorship network — YEL-EQUITY-033 (Extend)
15. Secured lender graph — YEL-EQUITY-022 (Extend)
16. Historical company names — YEL-CORE-001 (Extend)
17. Dissolved company research — YEL-CORE-016 (Extend)
18. Foreign company establishments — YEL-EQUITY-018 (Extend)
19. Filing document library — YEL-BRAIN-003 (Extend)
20. AI accounts extraction — YEL-BRAIN-005 (Extend)
21. Private company credit risk — YEL-DEALS-022 (Extend)
22. Overseas entity ownership — YEL-EQUITY-034 (Extend)
23. Legal entity classification — YEL-CORE-001 (Extend)
24. Regional business concentration — YEL-MACRO-058 (Extend)
25. Bulk company database — YEL-CORE-002 (Extend)
26. Bulk beneficial ownership — YEL-EQUITY-034 (Extend)
27. Bulk XBRL accounts — YEL-CORE-007 (Extend)
28. Real-time company alerts — YEL-TERMINAL-050 (Extend)
29. Real-time filing alerts — YEL-INTEL-006 (Extend)
30. Real-time insolvency alerts — YEL-INTEL-012 (Extend)
31. Real-time charge alerts — YEL-DEALS-030 (Extend)
32. Real-time director alerts — YEL-INTEL-010 (Extend)
33. Real-time ownership alerts — YEL-EQUITY-034 (Extend)
34. Real-time disqualification alerts — YEL-TERMINAL-012 (Extend)
35. Real-time exemption alerts — YEL-EQUITY-034 (Extend)
36. Real-time control statement alerts — YEL-EQUITY-034 (Extend)

## Evidence and constraints
[REST run](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45939207721), job 140309382734, independently inspected: profile, search, advanced search, filings pages 1 and 2, officers, charges, PSC and document metadata HTTP 200; PSC statements HTTP 404 for fixture only. No claim of all-endpoint or historical coverage. [Streaming reference](https://developer-specs.company-information.service.gov.uk/streaming-api/reference) and [connection guidance](https://developer-specs.company-information.service.gov.uk/streaming-api/guides/overview), checked 2026-11-26: maximum two simultaneous connections per account; nine documented feeds are not nine simultaneous entitlements. Company exemptions feed documented as in development. Use two prioritized persistent connections at most, scheduled permitted REST catch-up for remaining families, source timestamps, timepoint checkpoints and gap labels; no claim all nine are live concurrently. 429 wait at least one minute; no rapid reconnect; 416 requires snapshot/resync review. Single bounded credential probe only, no event body collection. Keyless bulk datasets separate. OGL applies only to eligible material; privacy and third-party rights gate remains. Suppress personal addresses, DOB, private identifiers and individual risk inference. No automated filings, protected identity probes, paid services or production deployment. Existing 436 feature rows retained; preserve historical status records.

## Streaming credential evidence — 2026-11-26 ET
Streaming run [45939595228](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45939595228), job 140310601111, independently inspected: GET /companies returned HTTP 200; credential accepted. No event payload read, stored or logged. Other eight endpoints, event schema, catch-up and long-running behavior unverified. No production activation.
