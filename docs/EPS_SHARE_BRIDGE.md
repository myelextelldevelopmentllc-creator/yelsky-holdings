# YEL-TERMINAL-027 · Quarterly EPS share counts

Open a filing from Monitor. The Terminal compares the basic and diluted weighted-average share counts for the same quarter. Incremental shares equal diluted less basic. The percentage uses basic shares as the denominator. Both inputs must have the same SEC accession, filing date and period, with the expected XBRL tags and units. The period guard allows 11 to 15 weeks. Reports include receipts filed strictly before the SEC publication cutoff.

The calculation is withheld for missing, mismatched, duplicate or reversed amounts. A reported zero difference is retained. Point-in-time shares keep their own filing link. There is no inference about issuance, repurchases, current diluted value or split-adjusted historical growth.

Use node tests/test_eps_share_bridge.cjs and node --test tests/test_terminal_filing_links.cjs. Run tests/browser_eps_share_bridge.py with a loopback fixture URL or add --archive for the December 19 publication.
