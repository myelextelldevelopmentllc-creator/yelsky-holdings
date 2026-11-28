(() => {
  "use strict";

  const MAX_BYTES = 2_000_000;
  const state = { snapshot: null, listings: null, activeJob: 0, drafts: new Map(), decisions: new Map(), exported: false };
  const $ = (id) => document.getElementById(id);

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function setStatus(message, alert = false) {
    const status = $("of-status");
    status.textContent = message;
    status.setAttribute("role", alert ? "alert" : "status");
  }

  async function readJsonFile(file) {
    if (!file) return null;
    if (file.size > MAX_BYTES) throw Error("File exceeds the 2 MB limit.");
    return JSON.parse(await file.text());
  }

  function isFigi(value) { return typeof value === "string" && /^[A-Z0-9]{12}$/.test(value); }

  function validateCandidateSnapshot(value) {
    if (!value || value.format !== "yelsky-openfigi-candidates-v1" ||
        typeof value.snapshot_id !== "string" || !/^[a-f0-9]{64}$/.test(value.snapshot_id) ||
        !Array.isArray(value.jobs) || value.jobs.length < 1 || value.jobs.length > 10)
      throw Error("This is not a valid bounded OpenFIGI candidate snapshot.");
    let count = 0;
    const seen = new Set();
    for (let index = 0; index < value.jobs.length; index++) {
      const job = value.jobs[index];
      if (!job || job.job_index !== index || !["TICKER", "ID_ISIN"].includes(job.id_type) ||
          typeof job.id_value !== "string" || !Array.isArray(job.candidates) ||
          !["matched", "warning", "error"].includes(job.outcome))
        throw Error("A mapping job is invalid or out of order.");
      for (let resultIndex = 0; resultIndex < job.candidates.length; resultIndex++) {
        const candidate = job.candidates[resultIndex];
        if (!candidate || !/^[a-f0-9]{64}$/.test(candidate.candidate_id || "") ||
            candidate.result_index !== resultIndex || !isFigi(candidate.figi) ||
            (candidate.composite_figi != null && !isFigi(candidate.composite_figi)) ||
            (candidate.share_class_figi != null && !isFigi(candidate.share_class_figi)) ||
            seen.has(candidate.candidate_id))
          throw Error("A candidate FIGI or candidate ID is invalid.");
        seen.add(candidate.candidate_id);
        count++;
      }
    }
    if (count !== value.candidate_count) throw Error("Candidate count does not match the snapshot.");
    return value;
  }

  function validateListingSnapshot(value) {
    if (!value || typeof value.snapshot_id !== "string" ||
        typeof value.snapshot_observed_at !== "string" || !Array.isArray(value.listings) ||
        value.listings.length > 100_000)
      throw Error("This is not a valid YELSKY listing snapshot.");
    for (const row of value.listings) {
      if (!row || typeof row.ticker !== "string" || typeof row.exchange !== "string" ||
          typeof row.security_name !== "string")
        throw Error("A listing row is missing its ticker, exchange or name.");
    }
    return value;
  }

  function getActiveJob() {
    return state.snapshot?.jobs[state.activeJob] || null;
  }

  function selectedDraft(candidate) {
    return state.drafts.get(candidate.candidate_id) || {
      note: "", evidence_url: "", attested: false,
      decision: state.decisions.get(candidate.candidate_id)?.decision || "",
    };
  }

  function validEvidenceUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
    } catch { return false; }
  }

  function captureDraft(candidate) {
    const card = document.querySelector(`[data-candidate="${candidate.candidate_id}"]`);
    if (!card) return selectedDraft(candidate);
    const draft = {
      note: card.querySelector("textarea").value.trim(),
      evidence_url: card.querySelector("input[type=url]").value.trim(),
      attested: card.querySelector("input[type=checkbox]").checked,
      decision: state.decisions.get(candidate.candidate_id)?.decision || "",
    };
    state.drafts.set(candidate.candidate_id, draft);
    return draft;
  }

  function renderJobPicker() {
    const select = $("of-job");
    select.replaceChildren();
    for (const job of state.snapshot.jobs) {
      const scope = job.scope ? ` · ${job.scope_type} ${job.scope}` : "";
      select.append(new Option(`${job.job_index + 1}. ${job.id_type} ${job.id_value}${scope} · ${job.outcome}`, String(job.job_index)));
    }
    select.disabled = false;
    select.value = String(state.activeJob);
  }

  function renderListingContext(job) {
    const host = $("of-context");
    host.replaceChildren();
    if (!state.listings) {
      host.append(node("p", "No listing snapshot loaded."));
      return;
    }
    const meta = node("p", `Listing snapshot ${state.listings.snapshot_id} · observed ${state.listings.snapshot_observed_at}`);
    host.append(meta);
    if (job.id_type !== "TICKER") {
      host.append(node("p", "This job uses an ISIN. The imported exchange directory does not contain ISINs, so it cannot corroborate this job." , "of-empty"));
      return;
    }
    const ticker = job.id_value.toUpperCase();
    const matches = state.listings.listings.filter((row) => row.ticker.toUpperCase() === ticker);
    if (!matches.length) {
      host.append(node("p", "No listing with the exact ticker string appears in this snapshot. Absence does not prove delisting.", "of-empty"));
      return;
    }
    host.append(node("p", `${matches.length} listing row${matches.length === 1 ? "" : "s"} share this ticker string. Venue equivalence is not inferred.`));
    for (const row of matches.slice(0, 100)) {
      const item = node("article", null, "of-match-item");
      item.append(node("strong", `${row.ticker} · ${row.exchange}`),
        node("small", row.security_name),
        node("small", `Classification: ${row.classification || "not supplied"} · CIK: ${row.cik || "not supplied"}`));
      host.append(item);
    }
    if (matches.length > 100) host.append(node("p", `Showing the first 100 of ${matches.length} matching rows.`));
  }

  function renderCandidates(job) {
    const host = $("of-candidates");
    host.replaceChildren();
    if (!job.candidates.length) {
      host.append(node("p", `${job.outcome.toUpperCase()}: ${job.message || "No candidate returned."}`, "of-empty"));
      return;
    }
    for (const candidate of job.candidates) {
      const draft = selectedDraft(candidate);
      const card = node("article", null, "of-candidate");
      card.dataset.candidate = candidate.candidate_id;
      card.append(node("h3", `Candidate ${candidate.result_index + 1}`));
      const grid = node("div", null, "of-figi-grid");
      for (const [label, value] of [["Venue FIGI", candidate.figi], ["Composite FIGI", candidate.composite_figi], ["Share-class FIGI", candidate.share_class_figi]]) {
        const item = node("div", null, "of-figi");
        item.append(node("small", label), node("code", value || "Not supplied"));
        grid.append(item);
      }
      card.append(grid);
      const existing = state.decisions.get(candidate.candidate_id);
      if (existing) card.append(node("p", `Decision recorded in this tab: ${existing.decision} by ${existing.reviewer}.`));

      const evidence = node("div", null, "of-evidence");
      const evidenceLabel = node("label", "Independent evidence URL (HTTPS)");
      const evidenceInput = document.createElement("input");
      evidenceInput.type = "url"; evidenceInput.required = true; evidenceInput.maxLength = 2048;
      evidenceInput.placeholder = "https://exchange.example/security/…"; evidenceInput.value = draft.evidence_url;
      evidenceLabel.append(evidenceInput); evidence.append(evidenceLabel);
      if (validEvidenceUrl(draft.evidence_url)) {
        const link = node("a", "Open evidence source");
        link.href = draft.evidence_url; link.target = "_blank"; link.rel = "noopener noreferrer";
        evidence.append(link);
      }
      card.append(evidence);

      const noteLabel = node("label", "Review note (at least 20 characters)");
      const note = document.createElement("textarea"); note.maxLength = 2000;
      note.placeholder = "Explain what the independent evidence establishes and why this mapping should be confirmed or rejected.";
      note.value = draft.note; noteLabel.append(note); card.append(noteLabel);
      const attestLabel = node("label", null, "of-attest");
      const attest = document.createElement("input"); attest.type = "checkbox"; attest.checked = draft.attested;
      attestLabel.append(attest, node("span", "I checked independent evidence. Ticker similarity alone does not establish this mapping."));
      card.append(attestLabel);
      const actions = node("div", null, "of-actions");
      const confirm = node("button", "Confirm mapping", "btn primary"); confirm.type = "button";
      const reject = node("button", "Reject candidate", "btn secondary"); reject.type = "button";
      const update = () => {
        captureDraft(candidate);
        const current = selectedDraft(candidate);
        const allowed = !!$("of-reviewer").value.trim() && current.note.length >= 20 &&
          validEvidenceUrl(current.evidence_url) && current.attested && !existing;
        confirm.disabled = !allowed; reject.disabled = !allowed;
      };
      evidenceInput.addEventListener("input", update); note.addEventListener("input", update); attest.addEventListener("change", update);
      confirm.addEventListener("click", () => record(candidate, "confirmed"));
      reject.addEventListener("click", () => record(candidate, "rejected"));
      actions.append(confirm, reject); card.append(actions);
      update(); host.append(card);
    }
  }

  function record(candidate, decision) {
    const draft = captureDraft(candidate);
    const reviewer = $("of-reviewer").value.trim();
    if (!reviewer || draft.note.length < 20 || !validEvidenceUrl(draft.evidence_url) || !draft.attested) return;
    state.decisions.set(candidate.candidate_id, {
      candidate_id: candidate.candidate_id, decision, reviewer,
      note: draft.note, evidence_url: draft.evidence_url, attested: true,
    });
    state.exported = false;
    render();
    setStatus(`${decision === "confirmed" ? "Confirmed" : "Rejected"} in this tab. Nothing has been added to the YELSKY identity master.`);
  }

  function render() {
    const job = getActiveJob();
    if (!job) return;
    renderListingContext(job);
    renderCandidates(job);
    $("of-export").disabled = state.decisions.size === 0;
  }

  function downloadLedger() {
    if (!state.snapshot || state.decisions.size === 0) return;
    const ledger = {
      format: "yelsky-openfigi-review-v1",
      snapshot_id: state.snapshot.snapshot_id,
      reviewed_at: new Date().toISOString(),
      decisions: [...state.decisions.values()],
    };
    const blob = new Blob([JSON.stringify(ledger, null, 2)], {type: "application/json"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "yelsky-openfigi-review-ledger.json"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    state.exported = true;
    setStatus(`${ledger.decisions.length} reviewed decision(s) exported. Import the ledger into the private database with the displayed CLI command.`);
  }

  $("of-candidate-file").addEventListener("change", async (event) => {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    try {
      state.snapshot = validateCandidateSnapshot(await readJsonFile(file));
      state.activeJob = 0; state.decisions.clear(); state.drafts.clear(); state.exported = false;
      renderJobPicker(); render();
      setStatus(`${state.snapshot.candidate_count} candidate(s) loaded from ${state.snapshot.job_count} bounded mapping job(s).`);
    } catch (error) {
      state.snapshot = null; state.decisions.clear(); state.drafts.clear();
      $("of-job").replaceChildren(new Option("Import candidates first", "")); $("of-job").disabled = true;
      $("of-context").replaceChildren(node("p", "No listing snapshot loaded.", "of-empty"));
      $("of-candidates").replaceChildren(node("p", "Import a sanitized OpenFIGI snapshot to display candidate IDs.", "of-empty"));
      $("of-export").disabled = true;
      setStatus(error.message || "Could not read candidate file.", true);
    }
  });
  $("of-listing-file").addEventListener("change", async (event) => {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    try {
      state.listings = validateListingSnapshot(await readJsonFile(file));
      render();
      setStatus(`Loaded ${state.listings.listing_count ?? state.listings.listings.length} listing observation(s). Ticker string matches are informational only.`);
    } catch (error) { state.listings = null; render(); setStatus(error.message || "Could not read listing file.", true); }
  });
  $("of-job").addEventListener("change", () => { state.activeJob = Number($("of-job").value); render(); });
  $("of-reviewer").addEventListener("input", render);
  $("of-export").addEventListener("click", downloadLedger);
  window.addEventListener("beforeunload", (event) => {
    if (state.decisions.size && !state.exported) { event.preventDefault(); event.returnValue = ""; }
  });
})();
