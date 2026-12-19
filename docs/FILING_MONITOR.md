# SEC filing monitor

Open News → SEC filing monitor. Filter the report's retained filing universe by an exact current ticker or CIK, form family and date. Click a CIK to see that issuer. The alert window starts **after** the chosen date and ends **on** the Through date. That date must precede the report cutoff. Watched filters to saved securities on this device. Each accession links to its canonical filing index. Review the document before drawing a conclusion.

This is a snapshot check with no push notification or background network access. Current ticker associations do not establish historical listing membership. An 8-K/A is a distinct filing. Conflicting records for a single issuer and accession are suppressed. The retained filing window limits historical completeness.

| ID | Change against #249 | Further verification |
|---|---|---|
| YEL-INTEL-004 | Dated 8-K and 8-K/A checks, including watchlist-only mode | Notification delivery and monitoring cadence |
| YEL-INTEL-006 | Paginated, deduplicated filing monitor with original indexes | Universe completeness and refresh |
| YEL-INTEL-008 | Current and combination form filters | Classify actual catalysts from source text |
| YEL-EQUITY-031 | Filing evidence by issuer and form | Include additional event types |
| YEL-TERMINAL-013 | Issuer-specific filing timeline | Broader history and historical identifiers |
| YEL-DEALS-008 | New review queue for 425, S-4, S-4/A and DEFM14A | Resolve parties, terms, amendments and deal status separately |

Offline developer review of stage 50466089378 on the 2026-12-19 exclusive cutoff returned 13,207 issuer/accession pairs from 4,197 CIKs. This includes 12,083 current reports, 296 amendments, 675 communications, 42 registrations, 73 registration amendments and 38 merger proxies. Earliest and latest observed filing dates were September 21 and December 17, 2026. No malformed or conflicting records were counted in this snapshot.

Developer tests use `node tests/test_filing_monitor.cjs`, `node tests/test_market_views.cjs` and `python3 tests/browser_filing_monitor.py http://127.0.0.1:9145/` with a locally served browser_financials fixture. The [desktop capture](design/review/filing-monitor.png) uses synthetic records. Independent review remains open.
