# Offline relationship review handoff — YEL-EXPOSURE-005/-017/-024

PR #127 introduced strict private evidence history. This increment adds a separate session handoff to the existing review interface. The original confirmations-only v1 export and CLI remain unchanged. New review events include confirmation, rejection and explicit revocation. Session handoffs are untrusted drafts, not graph edges; export before clearing, page reload or close. Existing browser decisions are not reconstructed into event history. Clearing the queue is not a revocation. The original v1 graph is not a strict historical graph.

## Private workflow

1. Use the existing review interface on permitted metadata only; export the session handoff.
2. Preview locally: `python -m research.relationship_review_bridge handoff.json`. This prints the exact canonical packet digest and event IDs; it does not write to a database.
3. Independently verify each cited source, exact publication time, scope, effective dates, direction, identities, rights decision and event order. Prepare a separate trusted local approval JSON with packet_sha256, operator, and events (object keyed by event_id). Each event approval has public_at, rights_reference, source_node, target_node, polarity (supports/contradicts), approval_note. Do not copy client timestamps into publication fields. Existing disclosed graph nodes only; unresolved legal parties stay pending outside the strict store. Do not use the legacy confirmation import as an identity shortcut.
4. Explicit local apply: `python -m research.relationship_review_bridge handoff.json --approval approval.json --db data/research.sqlite3`. Existing graph schema must already be initialized. All events are atomic; exact event replay is a no-op; mismatched approval digest, changed event, stale browser chronology or unresolved nodes fail closed. The database assigns receipt time, not the browser. A revocation requires a previously confirmed strict claim. Browser clock is a diagnostic only; operator must independently verify actual sequence. Generic legacy weight is not a financial exposure measure.
5. Query strict history through relationship_evidence_store.historical_snapshot, not the legacy UI graph.

Approval file is not cryptographic authentication or automatic rights verification. Keep files private, no public routes or automated import, no backfill or provider calls. Strict ledger remains dependency-gated. Session journal is intentionally bounded and ephemeral; v1 localStorage is not authoritative. The operator needs an independent documented identity/rights review. Existing UI only displays local review status; production strict graph read integration remains pending.

Synthetic tests verify explicit digest binding, exact replay, revocation, rejection, identity mapping and atomic failure. Browser regression tests from the existing suite must pass. No real benchmark labels or performance claims.
