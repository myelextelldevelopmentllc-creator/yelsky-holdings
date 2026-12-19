# Identity · Identifier converter

Open **Identity → Identifier converter** and search for an exact ticker or positive CIK with up to ten digits. The current published SEC snapshot is already available. Search stays local. Multiple listing rows can share a CIK. Select the CIK to visit the SEC issuer page. The snapshot date does not establish historical associations.

Preview a supported ticker to stage it in the existing batch reader. A nonempty batch is preserved. Preview never contacts OpenFIGI. Only a device with the existing grant can consent and submit the batch. CIKs and issuer names are excluded from that request. Search and batch fields clear on leaving Identity.

For optional private review select **Optional OpenFIGI file review** and load an authorized `yelsky-openfigi-candidates-v1` JSON file from the existing [offline importer](../research/openfigi_pilot.py). Choose Ticker or ISIN, type the exact input and narrow by exchange code or MIC. They are separate venue scopes. A blank search lists that input type. Only the file is queried. The live US ticker screen retains its own approval and authorization checks.

The converter shows all returned candidates, 20 rows at a time, preserving the original job and candidate order. A missing job, a no-match response, other provider warnings and errors remain distinct. Missing parent identifiers stay blank. The same identifier may legitimately occupy more than one role. Contradictory non-null parents for the same instrument flag all its occurrences, including across venue filters. Review flags are reversible in this tab and clear on file replacement, reset, leaving Identity or page exit. They have no effect on master records.

The 2 MB limit, 10 jobs and 200 results per job follow the importer. Snapshot and candidate IDs are recomputed from supplied receipt fields. This check cannot establish authenticity of source bytes, dates of legal effect or issuer links. The importer keeps a limited set of fields, so ADR and issuer evidence require independent research. Never infer an ADR from a FIGI. The converter has no reverse identifier search, raw download, live entitlement claim or public redistribution.

## Verification

Run `node tests/test_identifier_desk.cjs` and `python3 tests/browser_identifier_desk.py http://127.0.0.1:9330/` against the local Graphite SEC fixture. [Synthetic review example](design/review/identifier-desk.png). The browser test uses the actual repository normalizer with synthetic inputs and blocks remote requests. No provider credentials needed.

YEL-UI-028 and YEL-EQUITY-037 still need authorized provider samples and entitlement checks. YEL-UI-027 covers the local quality queue here. Operator credential state, latency, budgets and rights remain separate. Independent QA and release decisions are pending.
