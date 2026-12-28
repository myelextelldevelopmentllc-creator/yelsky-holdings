// Deliberate upload/download. Private research is never embedded in public assets.
function privateRecordKey(key) {
  return /^yelsky\.(watchlist\.v1|scans\.v1|investment\.[a-f0-9-]+|note\..+|review\..+|model\..+|brain\.notes\..+|terminal\.ledger)$/.test(
    key,
  );
}
async function privateRequest(path, options = {}) {
  const response = await fetch("/api/" + path, {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    ...options,
  });
  if (response.status === 401)
    throw Error("Sign in before syncing private research.");
  if (response.status === 503)
    throw Error(
      "Private storage is not configured yet. Your browser records remain available.",
    );
  if (response.status === 412)
    throw Error("Private account changed. Sign back in with the original account.");
  if (response.status === 409)
    throw Error(
      "Another device changed this record. Download and review before uploading.",
    );
  if (!response.ok)
    throw Error("Private sync failed (" + response.status + ").");
  return response.json();
}
const privateCheckpoint = "yelsky.sync.revisions";

async function withPrivateAccount(run) {
  async function begin() {
    const { authenticated, account } = await privateRequest("session");
    if (authenticated !== true || typeof account !== "string" || !/^[a-f0-9]{64}$/.test(account))
      throw Error("Unable to verify the private account. Sync stopped.");
    const saved = JSON.parse(localStorage.getItem(privateCheckpoint) || "{}");
    if (saved.account !== undefined && saved.account !== account)
      throw Error("This browser is linked to another private account. Use a separate browser profile.");
    // Legacy checkpoints have no account binding. Never use their revision
    // numbers to overwrite an existing remote record.
    const revisions = saved.account === account ? saved : { account };
    const headers = { "X-Yelsky-Account": account };
    return run(revisions, headers);
  }
  // Serialize manual account operations across tabs when Web Locks is available.
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request("yelsky-account-sync", begin) : begin();
}

async function privateSaveRecord(key) {
  if (!privateRecordKey(key)) throw Error("This record cannot be synced.");
  return withPrivateAccount((revisions, headers) => uploadPrivateRecord(key, revisions, headers));
}

async function uploadPrivateRecord(key, revisions, headers) {
  const path = "records/" + encodeURIComponent(key);
  const remote = await privateRequest(path, { headers });
  if (!Number.isSafeInteger(remote.revision) || remote.revision !== (revisions[key] ?? 0))
    throw Error("A saved server version changed. Download and review it before uploading.");
  const value = localStorage.getItem(key);
  if (value === null) throw Error("Local record changed. Review before uploading.");
  // Bind before sending. A lost acknowledgment must not leave the browser
  // free to retry against a different account.
  localStorage.setItem(privateCheckpoint, JSON.stringify(revisions));
  const result = await privateRequest(path, {
    method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ revision: remote.revision, value }),
  });
  if (result.revision !== remote.revision + 1)
    throw Error("Save not confirmed. Download and review before retrying.");
  revisions[key] = result.revision;
  localStorage.setItem(privateCheckpoint, JSON.stringify(revisions));
  return result;
}

function downloadPrivateRecords() {
  const before = new Map(Object.keys(localStorage).filter(privateRecordKey)
    .map(key => [key, localStorage.getItem(key)]));
  before.set(privateCheckpoint, localStorage.getItem(privateCheckpoint));
  return withPrivateAccount(async ({ account }, headers) => {
    const values = new Map(), revisions = { account };
    let after = "", count = 0;
    while (true) {
      const path = "records" + (after ? "?after=" + encodeURIComponent(after) : "");
      const { records, next } = await privateRequest(path, { headers });
      if (!Array.isArray(records) || records.length > 50 || (count += records.length) > 10000)
        throw Error("Invalid or oversized private download.");
      for (const { key, value, revision } of records) {
        if (typeof key !== "string" || key <= after || !Number.isSafeInteger(revision) || revision < 1)
          throw Error("Invalid private record. Download stopped.");
        after = key;
        if (!privateRecordKey(key) || typeof value !== "string") continue;
        values.set(key, value);
        revisions[key] = revision;
      }
      if (next === null) break;
      if (!records.length || next !== after) throw Error("Invalid private download cursor.");
    }
    const restored = values.size;
    values.set(privateCheckpoint, JSON.stringify(revisions));
    for (const key of values.keys()) {
      if (localStorage.getItem(key) !== (before.get(key) ?? null))
        throw Error("Local research changed during download. Review before retrying.");
    }
    // Write smaller values first, including when rolling back a quota failure.
    function apply(source) {
      const grow = [];
      for (const key of values.keys()) {
        const value = source.get(key), current = localStorage.getItem(key);
        if (value == null) localStorage.removeItem(key);
        else if (current === null || value.length > current.length) grow.push(key);
        else if (current !== value) localStorage.setItem(key, value);
      }
      for (const key of grow) localStorage.setItem(key, source.get(key));
    }
    try {
      apply(values);
    } catch {
      apply(before);
      throw Error("Could not save the download. Previous browser records restored.");
    }
    return restored;
  });
}

function initPrivateSync() {
  const panel = interfaceNode("section", undefined, "health-section"),
    status = interfaceNode(
      "p",
      "Notes, Brain decisions, the paper ledger, watchlists, presets and model drafts remain in this browser until you explicitly sync.",
      "val-note",
    );
  panel.id = "private-storage";
  panel.append(interfaceNode("h2", "Private research storage"));
  panel.append(interfaceNode("p", "Use a separate browser profile for each account. Local research remains readable in this profile after sign-out. Sign in and choose Upload browser research to copy eligible records to your private account. Download private research copies server records into this browser and replaces matching local records. The imported Brain library stays on this device; private storage does not contain its research text, connect to a broker or place trades.", "val-note"));
  const filesLink = interfaceNode("a", "Open Brain source files →");
  filesLink.href = "#brain";
  panel.append(filesLink);
  const sign = interfaceNode(
    "a",
    "Sign in to private research ↗",
    "btn secondary",
  );
  sign.href = "/api/login";
  sign.target = "_blank";
  sign.rel = "noopener";
  panel.append(sign);
  panel.append(action("Check account storage", async () => {
    status.textContent = "Checking private account storage…";
    try {
      await withPrivateAccount((_, headers) => privateRequest("records", { headers }));
      status.textContent = "Private account storage is available for this signed-in browser. Upload and download remain manual.";
    } catch (error) {
      status.textContent = error.message;
    }
  }));
  const upload = action("Upload browser research", async () => {
    upload.disabled = true;
    try {
      const count = await withPrivateAccount(async (revisions, headers) => {
        const keys = Object.keys(localStorage).filter(privateRecordKey);
        for (const key of keys) await uploadPrivateRecord(key, revisions, headers);
        return keys.length;
      });
      status.textContent =
        count +
        " private records uploaded. Up to 20 server versions are retained per record.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      upload.disabled = false;
    }
  });
  const download = action("Download private research", async () => {
    if (
      !confirm(
        "Replace matching browser records with saved private research? Export or upload unsynced changes first.",
      )
    )
      return;
    download.disabled = true;
    try {
      const count = await downloadPrivateRecords();
      status.textContent =
        "Downloaded " +
        count +
        " records. Reload to apply watchlists and presets.";
      const reload = action("Reload saved research", () => location.reload());
      panel.append(reload);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      download.disabled = false;
    }
  });
  panel.append(upload, download, status);
  $("view-data").append(panel);
}
