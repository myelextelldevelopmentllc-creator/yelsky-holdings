# Interface and Lab

See [Master Blueprint](../MASTER_BLUEPRINT.md) and [audit](../REPOSITORY_AUDIT.md). Global scope and source rights apply.

| ID | Requirement | Status |
|---|---|---|
| YEL-UI-001 | Dense global homepage | Planned / unverified |
| YEL-UI-002 | Universal command bar | Partial / repo evidence; untested |
| YEL-UI-003 | Keyboard shortcuts | Partial / repo evidence; untested |
| YEL-UI-004 | Dockable resizable panels | Planned / unverified |
| YEL-UI-005 | Linked ticker context | Planned / unverified |
| YEL-UI-006 | Saved workspaces | Planned / unverified |
| YEL-UI-007 | Multi-monitor and ultrawide | Planned / unverified |
| YEL-UI-008 | Financial tables | Partial / repo evidence; untested |
| YEL-UI-009 | Interactive charts | Partial / repo evidence; untested |
| YEL-UI-010 | Graph navigation | Planned / unverified |
| YEL-UI-011 | Map layers | Planned / unverified |
| YEL-UI-012 | AI sidebar everywhere | Planned / unverified |
| YEL-UI-013 | Research notes | Partial / repo evidence; untested |
| YEL-UI-014 | Excel CSV PDF exports | Partial / repo evidence; untested |
| YEL-UI-015 | Python research environment | Planned / unverified |
| YEL-UI-016 | Custom algorithms | Planned / unverified |
| YEL-UI-017 | Help and command directory | Partial / repo evidence; untested |
| YEL-UI-018 | User accounts and permissions | Partial / repo evidence; untested |
| YEL-UI-019 | Notifications | Planned / unverified |
| YEL-UI-020 | Accessibility | Planned / unverified |

## v0.2 extension

See [expansion specification](../V02_EXPANSION.md) for dependencies, evidence and acceptance criteria. Existing requirements above remain unchanged.

| ID | Requirement or expanded scope | Disposition |
|---|---|---|
| YEL-UI-021 | Feature parity validation | New — planned / unverified |
| YEL-UI-022 | Cross-panel data inspector | New — planned / unverified |

## v0.3 additions and approved navigation scope
- YEL-UI-023 — Function favorites and pins: Pin/unpin functions and entities; persist by owner or browser and preserve legacy state.
- YEL-UI-024 — Navigation and entity history: Back/forward and recent entities restore valid panel context without destroying unsaved model edits.
- YEL-UI-025 — Shared historical date context: Linked panels use explicit as-of date and publication cutoff; unsupported historical views show unavailable.
- YEL-UI-026 — Cross-panel filter propagation: Opt-in linked group filters for country, industry, entity and time; independent panels stay unchanged.
- YEL-UI-027 — API Control Center: Display redacted credential status, entitlement, quota, last success, latency, freshness, coverage and rights; no keys in browser or logs.
Existing UI IDs retain functionality; see ../IMPLEMENTATION_PLAN_V03.md for parity, routes and acceptance gates.
