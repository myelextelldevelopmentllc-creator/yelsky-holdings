# EDINET owner-approved specifications

Owner approved all 29 EDINET capabilities on 2026-11-27 ET: four new permanent IDs and 25 extensions, 445 features, 212 source/access records, 55 distinct credential/contact references. [Approved specifications](EDINET_APPROVED_CAPABILITIES.md) and [proposal map](EDINET_APPROVED_PROPOSAL_MAP.csv). Existing EDINET_API_KEY reused; two keyless reference source rows added. Independently inspected run 45942026150: six HTTP 200 responses; both list modes returned 333 records on 2026-11-25 JST; document types 1, 2, 3, 5 container checks passed; type 4 no eligible fixture, untested. No application coding, paid access or deployment.

## Approved capabilities and dispositions
1. Bilingual Disclosure Workbench — YEL-UI-030 (New)
2. Tender Offer Intelligence — YEL-DEALS-031 (New)
3. Investment Fund Disclosure Explorer — YEL-TERMINAL-054 (New)
4. Disclosure Withdrawal and Lifecycle Monitor — YEL-INTEL-006 (Extend)
5. International Accounting Taxonomy Monitor — YEL-CORE-007 (Extend)
6. Corporate Cross-Shareholding Intelligence — YEL-EQUITY-038 (New)
7. Japanese issuer and fund discovery — YEL-CORE-002 (Extend)
8. EDINET identifier reconciliation — YEL-CORE-005 (Extend)
9. Japanese annual financial reports — YEL-TERMINAL-014 (Extend)
10. Semiannual and historical quarterly reports — YEL-TERMINAL-014 (Extend)
11. Japanese GAAP and IFRS normalization — YEL-CORE-007 (Extend)
12. Consolidated versus standalone financial analysis — YEL-TERMINAL-014 (Extend)
13. Historical financial restatement tracking — YEL-TERMINAL-029 (Extend)
14. XBRL and CSV financial ingestion — YEL-BRAIN-005 (Extend)
15. Large shareholder position changes — YEL-EQUITY-006 (Extend)
16. Securities offerings and capital raising — YEL-DEALS-010 (Extend)
17. Share repurchase disclosures — YEL-DEALS-011 (Extend)
18. Extraordinary corporate event reports — YEL-EQUITY-031 (Extend)
19. Auditor opinions and internal control reports — YEL-EQUITY-020 (Extend)
20. Related-party transaction analysis — YEL-TERMINAL-012 (Extend)
21. Executive compensation analysis — YEL-TERMINAL-009 (Extend)
22. Corporate governance intelligence — YEL-TERMINAL-012 (Extend)
23. Sustainability disclosures — YEL-EQUITY-030 (Extend)
24. Workforce and employee compensation statistics — YEL-EQUITY-017 (Extend)
25. Business segment profitability analysis — YEL-TERMINAL-005 (Extend)
26. Corporate risk factor extraction — YEL-TERMINAL-008 (Extend)
27. Japanese corporate filing alerts — YEL-INTEL-006 (Extend)
28. Multilingual AI filing analysis — YEL-BRAIN-004 (Extend)
29. Historical filing library — YEL-BRAIN-003 (Extend)

## Evidence and constraints
[Run 45942026150](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45942026150), job 140318254283: six successful requests; two list modes and four container-format checks. No eligible English-document fixture. Document contents not parsed; taxonomy/form-code workbook retrieval and detailed form-code inventory pending. API query key server-side only; no logging query URLs; no redirects or automatic retries; conservative sequential budgets, stop on provider limits. Public eligibility, legalStatus, withdrawal, disclosure and retention windows are hard gates, not just UI labels. No unauthorized modification or translation of official taxonomy; local mappings separate. Source-specific copyright, privacy, external AI, export and republication review required. Retain original language, values, units, dates, contexts and corrections with source evidence where permitted; no inferred ownership or financial data. Existing 441 feature rows preserved, new runtime unverified. See [audit](EDINET_CAPABILITY_AUDIT.md) and [proposal map](EDINET_APPROVED_PROPOSAL_MAP.csv) for acceptance criteria.
