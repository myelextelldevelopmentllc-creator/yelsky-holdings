# Manual private account sync and recovery

Scope includes the account API and private state checks for YEL-CORE-015 and YEL-UI-021. The records also support YEL-UI-006, YEL-UI-013, YEL-UI-018, YEL-TERMINAL-049 and YEL-RISK-020. These checks cover only part of each requirement.

## Protect the local copy

Use one trusted browser profile per account. Local notes, watchlists, drafts, decision records, the paper ledger and preferences remain available in that profile after signing out. Anyone with access to the unlocked profile can read them. A new profile or an older device with no account binding cannot prove who created its local records. Check the signed-in account and those records before the first upload. Keep personal exports outside the public report and repository.

The organization account uses Cloudflare Access and D1. The Worker restricts access to the configured email and scopes rows to the verified issuer and subject. The browser keeps an opaque account tag with its revision numbers. The tag is a continuity check only. Every request still needs a valid Access session. The encrypted [device vault](VAULT_DEVICE_QA.md) has separate pairing, deletion and recovery controls. Account sync excludes vault keys, workspace layouts, local preferences and the imported Brain library.

## Recover without overwriting edits

1. Save a separate private copy of unsynced edits. If an encrypted vault is also paired, pause its automatic sync and retain the pairing code before replacing any local data.
2. Sign in to the original account. Choose **Check account storage**. An account mismatch stops sync. If changing accounts, use a fresh browser profile. A new client requires the updated Worker to confirm the account. Older clients retain the original Access restrictions but lack this continuity check.
3. On a new device, after an interruption or when upgrading from an old unbound revision list, choose **Download private research**. Confirmation replaces matching local records. The browser checks account continuity on each page, rejects inconsistent cursors and duplicate keys, and checks for edits before applying the download. It attempts to restore the previous values on a storage failure. Reload and review the records before uploading.
4. Uploads save one record at a time. A conflict or interruption may leave earlier records committed. Do not assume a failed acknowledgment means the server rejected a save. Preserve local edits and download again to reconcile. Old server versions are retained up to 20 per record. The client does not offer version browsing.
5. Deleting a local record does not erase its D1 history. The D1 record API rejects DELETE for every account. Contact the storage administrator for the approved retention and deletion procedure. **Delete snapshot** applies only to the encrypted device vault.

## Evidence and remaining release checks

Run `node --test tests/test_private_worker.mjs tests/test_private_sync.cjs` from the project root. The tests use synthetic signed identities, disposable SQLite tables and a browser storage fixture. For the browser checks, use Node 24 with built-in SQLite, Python with Playwright and Chromium. Run both commands from the repository root.

```sh
PYTHONPATH=. python -B tests/browser_account_recovery.py -v
PYTHONPATH=. python -B tests/browser_vault_devices.py -v
```

The first test generates a temporary report. Five independent Chromium profiles at 1440 or 390 pixels use an intercepted loopback URL. A local Node pipe runs the actual Access Worker with ephemeral test identities and an in-memory SQLite database. The test covers both devices, stale revisions, subject changes, reconnecting the original account, an unrelated subject, an anonymous visitor and an unauthorized email. The second test exercises the encrypted vault separately. Neither requires a running site, provider credentials or a Cloudflare account.

Before promotion, independently verify the Access policy, session expiry and revocation, the actual D1 binding, identity changes, recovery, retention, exports and deletion on an authorized isolated staging setup. Check every account on a separate device. Keep the document proxy and hosted inference disabled. No production verification is implied. The browser cannot guarantee rollback after a crash or simultaneous writes from other local tools. Paginated downloads do not provide a single database snapshot.
