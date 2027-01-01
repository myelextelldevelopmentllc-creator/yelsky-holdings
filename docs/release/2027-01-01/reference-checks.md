# Local reference review

Proposed owner changes against 00766d38603583bd1a67efdfa0e2fa9e8fe60a05. These checks require no provider call or private data. Registry approval and earning live coverage require independent source evidence.

* YEL-CORE-021 · commodity-labels.patch. The supported HTS detail rows contain eight or ten digits, and Schedule B reporting rows contain ten. Preserve exact original spelling, dots and leading zeros. Broader chapters and headings may be different levels of the hierarchy. They are outside this detail-row check. Both sides of each supplied relationship must match the local format. A match does not validate an edition, table, citation, code membership or entitlement. The local reader explicitly reports these limits.
* YEL-CORE-022 · venue-clock.patch. Reject a conflicting time zone on an XNYS packet using the Eastern clock in the [retained venue note](../../VENUE_SESSIONS.md). Accept the US/Eastern alias. No other MIC is inferred. The result marks the supplied schedule unverified. Authoritative venue matching, exception calendars, licensing and real reported prints remain outstanding.

Copy scripts/audit_reference_guards.cjs into a disposable checkout of the base. Save the patches separately and use the existing offline Node runtime. The initial audit includes new status expectations and should fail. Review those failures before continuing.

```sh
node scripts/audit_reference_guards.cjs
git apply --check "$review_dir/commodity-labels.patch" "$review_dir/venue-clock.patch"
git apply "$review_dir/commodity-labels.patch" "$review_dir/venue-clock.patch"
node scripts/audit_reference_guards.cjs
node tests/test_commodity_codes.cjs
node tests/test_venue_sessions.cjs
node tests/test_workbench_js.cjs
```

The base passed 3 of 31 controls. The proposals passed 31 of 31 and the three existing Node files. Controls include explicit provenance flags. These are synthetic boundaries. No outcome promotes a source, original calendar, or current listing.
