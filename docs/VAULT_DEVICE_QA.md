# Device vault recovery

YEL-UI-006, YEL-UI-013, YEL-UI-018, YEL-TERMINAL-049 and YEL-RISK-020

## What the status means

- **Sync pending** means a check or write did not finish. Keep Graphite visible and reconnect. The browser checks the saved revision before retrying. An interrupted upload leaves incoming changes unapplied until the merged write succeeds. If a save times out before delivery, a retry may advance the revision even when you have undone every edit. This prevents the delayed save from overwriting your undo.
- **Review conflict** lets you choose between concurrent changes to a record, including an edit on one device and deletion on another. An interrupted write can also require review if you edit or undo a change while waiting. Cancel the final confirmation to leave both copies in place.
- **Restore required** means a paired device saw a missing snapshot, a lower revision or a different encrypted snapshot at the same revision. Automatic updates stop. The device remembers this pause on reload. Save any local edits you need to keep. Choose **Lock** and then restore the intended snapshot with its pairing code. If the snapshot was deliberately deleted, create a new code for a new vault.
- **Pause automatic sync** and **Lock** forget this browser’s pairing. They keep its local research. **Delete snapshot** removes the saved remote copy after confirmation.

Use a new code for a new vault. The service counts revisions from one after deletion. If a device misses the deletion and someone reuses the old code long enough to advance past the device’s saved revision, the client cannot distinguish that replacement from normal changes.

## Local verification

Run from the repository root with Node, Python, Playwright and Chromium installed.

```sh
node --test tests/test_vault_devices.cjs tests/test_vault_merge.cjs tests/test_vault_templates.cjs tests/test_connected.mjs
python -B tests/browser_vault_devices.py -v
```

The browser test generates a local report and runs separate Chromium contexts at 1440 and 390 pixels. Both use real browser encryption, IndexedDB, Web Locks and local storage. Playwright serves the report from the temporary fixture and intercepts the vault URL. A local Node process runs the connected Worker and GraphiteStore against disposable in-memory storage. The rate limiter always allows these local requests. Before changing either copy, automatic sync saves the pending encrypted snapshot in IndexedDB alongside the last shared version. If the saved and local versions differ after an uncertain commit, sync asks for review. The test blocks unrelated requests and uses synthetic records. No real account, hosted data or provider access is required.

| Exercise | Required result |
| --- | --- |
| Save and restore | Notes, a Brain record and a paper ledger transfer. Pins stay local. Restore keeps unrelated local edits. |
| Stale save and delete | Both receive a version conflict. The latest snapshot survives. |
| Disconnected edits | Independent notes and watchlist changes converge after reconnection. A conflicting deletion requires confirmation. |
| Interrupted write | A failed upload leaves both local records intact. A later edit elsewhere arrives without a false conflict. Losing the reply after a successful write causes no duplicate revision. |
| Undo during an upload | An undo survives a lost reply and reload, or an edit made while a successful reply is delayed. Review lets the user keep that edit and accept the other device’s draft. |
| Delayed delivery | After a timeout, a retry that arrives first preserves the undo and the late request receives a conflict. If the original arrives between the retry’s read and write, the device keeps the undo through reload for review. |
| Storage failures | An aborted IndexedDB checkpoint leaves incoming changes unapplied. A restore that exceeds local storage quota rolls back all affected notes. |
| Lock in another tab | A delayed restore reply cannot reopen the pairing or overwrite newer browser notes. |
| Pause, reload and lock | Automatic pairing resumes after an ordinary reload. Pausing or locking removes the saved pairing. |
| Delete or replace a snapshot | The other device keeps its local note, pauses and requires explicit recovery. |

The network failures are simulated before delivery and after the local Worker commits. These checks do not measure hosted availability, distributed storage behavior, or physical mobile device performance.
