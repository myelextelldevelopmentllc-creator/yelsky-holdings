// Deliberate upload/download. Private research is never embedded in public assets.
function privateRecordKey(key) {
  return /^yelsky\.(watchlist\.v1|scans\.v1|investment\.[a-f0-9-]+|note\..+|review\..+|model\..+|brain\.notes\..+|terminal\.ledger)$/.test(
    key,
  );
}
async function privateRequest(path, options = {}) {
  const response = await fetch("/api/" + path, {
    credentials: "same-origin",
    redirect: "error",
    ...options,
  });
  if (response.status === 401)
    throw Error("Sign in before syncing private research.");
  if (response.status === 503)
    throw Error(
      "Private storage is not configured yet. Your browser records remain available.",
    );
  if (response.status === 409)
    throw Error(
      "Another device changed this record. Download and review before uploading.",
    );
  if (!response.ok)
    throw Error("Private sync failed (" + response.status + ").");
  return response.json();
}
async function privateSaveRecord(key) {
  if (!privateRecordKey(key)) throw Error("This record cannot be synced.");
  const revisions = JSON.parse(localStorage.getItem("yelsky.sync.revisions") || "{}");
  const remote = await privateRequest("records/" + encodeURIComponent(key));
  if (remote.revision !== 0 && revisions[key] !== remote.revision)
    throw Error("A saved server version exists. Download and review it before uploading.");
  const result = await privateRequest("records/" + encodeURIComponent(key), {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision: remote.revision, value: localStorage.getItem(key) }),
  });
  revisions[key] = result.revision;
  localStorage.setItem("yelsky.sync.revisions", JSON.stringify(revisions));
  return result;
}
// Validate the complete download before replacing browser records. Writes are
// synchronous. Restore successful writes in reverse order if storage fills up.
function applyPrivateRecords(records) {
  const revisions = {};
  for (const row of records) {
    if (!row || typeof row.key !== "string" || !privateRecordKey(row.key) ||
        Object.hasOwn(revisions, row.key) || typeof row.value !== "string" ||
        !Number.isSafeInteger(row.revision) || row.revision < 1)
      throw Error("Invalid private download. Browser records were kept.");
    revisions[row.key] = row.revision;
  }
  const written = [];
  try {
    for (const { key, value } of records) {
      const previous = localStorage.getItem(key);
      localStorage.setItem(key, value);
      written.push([key, previous]);
    }
    localStorage.setItem("yelsky.sync.revisions", JSON.stringify(revisions));
  } catch (error) {
    let failed = false;
    for (const [key, previous] of written.reverse()) {
      try {
        if (previous === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
      } catch {
        failed = true;
      }
    }
    if (failed) throw Error("Restore incomplete. Check browser records before syncing.");
    throw error;
  }
  return records.length;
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
  panel.append(interfaceNode("p", "Your browser saves notes, Brain decisions, watchlists, scan presets, model drafts and the paper ledger locally. Sign in and choose Upload browser research to copy eligible records to your private account. Download private research copies server records into this browser and replaces matching local records. The imported Brain library stays on this device; private storage does not contain its research text, connect to a broker or place trades.", "val-note"));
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
      await privateRequest("records");
      status.textContent = "Private account storage is available for this signed-in browser. Upload and download remain manual.";
    } catch (error) {
      status.textContent = error.message;
    }
  }));
  const upload = action("Upload browser research", async () => {
    upload.disabled = true;
    try {
      const revisions = JSON.parse(
        localStorage.getItem("yelsky.sync.revisions") || "{}",
      );
      let count = 0;
      for (const key of Object.keys(localStorage).filter(privateRecordKey)) {
        const remote = await privateRequest(
          "records/" + encodeURIComponent(key),
        );
        if (remote.revision !== 0 && revisions[key] !== remote.revision)
          throw Error(
            "Download existing private research before replacing " + key + ".",
          );
        const result = await privateRequest(
          "records/" + encodeURIComponent(key),
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              revision: remote.revision,
              value: localStorage.getItem(key),
            }),
          },
        );
        revisions[key] = result.revision;
        localStorage.setItem(
          "yelsky.sync.revisions",
          JSON.stringify(revisions),
        );
        count++;
      }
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
      const records = [];
      let after = "";
      do {
        const result = await privateRequest(
          "records" + (after ? "?after=" + encodeURIComponent(after) : ""),
        );
        if (!Array.isArray(result?.records) || result.records.length > 50 ||
            (result.next !== null && (typeof result.next !== "string" ||
              result.next <= after || result.next !== result.records.at(-1)?.key)))
          throw Error("Invalid private download. Browser records were kept.");
        records.push(...result.records);
        after = result.next;
        if (records.length > 10000)
          throw Error("Too many records; contact support.");
      } while (after);
      const count = applyPrivateRecords(records);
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
