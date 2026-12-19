# International filing revision evidence preparation

Stage 3 existing YEL-CORE-008/009/012, YEL-TERMINAL-029 and YEL-INTEL-006. Initial main 38c5361aa4bbe121c0c41e662ea7a8b5b15bec51. PR #144 merged, exact-head CI passed; nine active PRs and relevant branches inspected. UK filing history and snapshot reconciliation already exist. Leave UK, canonical accounting, corporate relationships, Brain ingestion and parallel CI untouched.

## Contract
Synthetic-only in-memory Japanese EDINET and Korean Open DART filing revision evidence. Explicit reviewed source-family and parent IDs, original/amendment/withdrawal events, independent public and local-knowledge times, SHA-256 of bounded synthetic evidence bytes. Exact duplicates collapse; contradictory event identities rejected. Select only evidence within both cutoffs. Missing parents, simultaneous events without ordering evidence, branching/cycles, conflicting source-family assignment and unknown withdrawal targets fail closed. A known withdrawal blocks the family; no restoration, partial-amendment or legal-status inference. Later conflicting evidence is not projected backwards. Candidate status is limited to reviewed fixture chain, never verified full history or authorization to retrieve or serve documents. Separate source namespaces; no canonical company assignments. No inferred links from filing titles, current corporate master or adjacent dates. No financial figures or document contents retained.

## Remaining gates
Provider-specific explicit amendment linkage and status evidence, dated identity reconciliation, actual public release time or conservative bounds, document-specific rights and live schema conformance. EDINET and Open DART adapters remain separate; no production integration, APIs, new credentials or paid services. UK annotation and associated-filing semantics not assumed equivalent. Eight synthetic test methods; comprehensive CI on current base required. No automatic merge.

Audit follow-up: conflicting cross-family document or parent references now return all eligible conflicting evidence, rather than hiding the reason for abstention. Both cutoffs apply to conflicts. One added regression test.
