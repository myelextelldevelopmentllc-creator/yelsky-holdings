# Published issuer lookup

YEL-CORE-001, YEL-CORE-002 and YEL-CORE-003. In Identity, use Published listings for exact ticker, SEC CIK or a name fragment. Select Show CIK to check other listings tied to that registrant. The screen uses the current report in memory, without sending a query. It preserves ambiguous symbols and distinct venues. An absent CIK stays unresolved. The SEC link goes to the public registrant.

This is a read-only view. A registrant ID alone cannot establish continuity of a security, a global entity match, an effective date or a delisting. Optional listing history audit keeps the existing local timeline and its own cutoff separate.

Run node tests/test_site_directory.cjs and tests/browser_site_directory.py with a loopback URL. Add --archive to check pagination on the existing December 19 archive. tests/browser_listing_reader.py covers the optional private timeline.
