# Identity · Identifier converter

Open **Identity → Identifier converter** and search for an exact ticker or positive CIK with up to ten digits. The current published SEC snapshot is already available. Search stays local. Multiple listing rows can share a CIK. Select the CIK to visit the SEC issuer page. The snapshot date does not establish historical associations.

Preview a supported ticker to stage it in the existing batch reader. A nonempty batch is preserved. Preview never contacts OpenFIGI. Only a device with the existing grant can consent and submit the batch. CIKs and issuer names are excluded from that request. Search and batch fields clear on leaving Identity.

## Check public FIGI roles

For YEL-EQUITY-037, open **Check FIGI roles**. Enter one or more public identifiers under **Instrument FIGI**, **Composite FIGI** or **Share class FIGI** and choose **Check identifiers**. Blank fields impose no condition. Each entered field must match its own role on the same row. The checker runs in this tab without a file, enrollment or provider request. It clears matches on edit and clears the fields on closing the review or leaving Identity. It never stages a batch, stores an input, builds a link from it or writes a security master record.

The [OpenFIGI FAQ](https://www.openfigi.com/about/faq) describes the two provider prefixes covered here, BB and KK. A FIGI has 12 characters. G occupies the third position, the next eight positions hold consonants or digits, and the last digit checks the preceding characters. The checker accepts simple ASCII case differences and surrounding spaces. For a format check, try the FAQ example `BBG000BLNQ16`. Its check digit passes. Replacing the last digit with 5 fails.

The December 26, 2026 review covers nine instrument rows. Earlier reports offer format checks only. The review date records when the sources were inspected. It cannot date a listing or prove that an identifier was assigned at a particular time.

| Instrument FIGI | Composite FIGI | Share class FIGI | Public evidence |
| --- | --- | --- | --- |
| BBG000BLNNH6 | BBG000BLNNH6 | BBG001S5S399 | [Documentation example](https://www.openfigi.com/api/documentation) and [registry](https://www.openfigi.com/id/BBG000BLNNH6) |
| BBG000NHN466 | BBG000NHN304 | BBG001S5S399 | [Documentation example](https://www.openfigi.com/api/documentation) |
| BBG000NRMJ71 | BBG000NRMD01 | BBG001S5S399 | [Documentation example](https://www.openfigi.com/api/documentation) |
| BBG009R4CLR3 | Null | Null | [Documentation example](https://www.openfigi.com/api/documentation) |
| BBG0002ZTPD8 | BBG0002ZTPD8 | Null | [Documentation example](https://www.openfigi.com/api/documentation) |
| BBG00W5FR2T5 | BBG00W5FR2T5 | BBG00W5FR3L1 | [Registry](https://www.openfigi.com/id/BBG00W5FR2T5) |
| BBG01X4QY3R1 | BBG01X4QY3R1 | BBG01X4QY4Q0 | [Registry](https://www.openfigi.com/id/BBG01X4QY3R1) |
| BBG01J1GXZF0 | BBG01J1GXZF0 | BBG01J1GY084 | [Registry](https://www.openfigi.com/id/BBG01J1GXZF0) |
| BBG000H4FSM0 | Not shown | Not shown | [Registry](https://www.openfigi.com/id/BBG000H4FSM0) |

Try `BBG001S5S399` in the share class field. Three instruments remain separate. Using `BBG000BLNNH6` for both instrument and composite is consistent with the first row. Supplying a different known parent flags a discrepancy for review. An explicit null in the documentation and a field omitted from a registry page both leave the relationship unknown. Missing evidence cannot establish a conflict.

The documentation rows are examples. A successful check or selected match cannot establish assignment, venue, issuer identity, an ADR relationship or a complete instrument history. Use independent filings for issuer and depositary evidence. The source links are fixed and open only on request. This selection uses only public FIGI strings and their roles under the [OpenFIGI public domain dedication](https://www.openfigi.com/docs/terms-of-service). It contains no input identifiers from other systems, security names, provider descriptions or raw responses. Live mapping and rights for other fields remain separate.

## Optional file review

For optional private review select **Optional OpenFIGI file review** and load an authorized `yelsky-openfigi-candidates-v1` JSON file from the existing [offline importer](../research/openfigi_pilot.py). Choose Ticker or ISIN, type the exact input and narrow by exchange code or MIC. They are separate venue scopes. A blank search lists that input type. Only the file is queried. The live US ticker screen retains its own approval and authorization checks.

The converter shows all returned candidates, 20 rows at a time, preserving the original job and candidate order. A missing job, a no-match response, other provider warnings and errors remain distinct. Missing parent identifiers stay blank. The same identifier may legitimately occupy more than one role. Contradictory non-null parents for the same instrument flag all its occurrences, including across venue filters. Review flags are reversible in this tab and clear on file replacement, reset, leaving Identity or page exit. They have no effect on master records.

The 2 MB limit, 10 jobs and 200 results per job follow the importer. Snapshot and candidate IDs are recomputed from supplied receipt fields. This check cannot establish authenticity of source bytes, dates of legal effect or issuer links. The importer keeps a limited set of fields, so ADR and issuer evidence require independent research. Never infer an ADR from a FIGI. The converter has no reverse identifier search, raw download, live entitlement claim or public redistribution.

## Verification

Run `node --test tests/test_public_figi_roles.cjs` and `python3 -B tests/browser_public_figi_roles.py` for the public role checks, cutoff, static links and isolation at seven widths. Both checks are offline.

Run `node tests/test_identifier_desk.cjs` and `python3 tests/browser_identifier_desk.py http://127.0.0.1:9330/` against the local Graphite SEC fixture. [Synthetic review example](design/review/identifier-desk.png). The browser test uses the actual repository normalizer with synthetic inputs and blocks remote requests. No provider credentials needed.

YEL-UI-028 and YEL-EQUITY-037 still need authorized provider samples and entitlement checks. YEL-UI-027 covers the local quality queue here. Operator credential state, latency, budgets and rights remain separate. Independent QA and release decisions are pending.
