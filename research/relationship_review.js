/* Local review and display only. No relationship is inferred or uploaded automatically. */
;(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const KEY = "yelsky.disclosed-relationship-review.v1";
  const MAX_BYTES = 1_000_000, MAX_ROWS = 1000;
  const imported = { edges: [], focal: "" };
  const decisions = new Map();
  // This session journal is a handoff, never authoritative private history.
  const journal = [];
  const safeUrl = value => {
    try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
    catch { return null; }
  };
  const nodeValid = node => node && ((node.kind === "issuer" && /^\d{10}$/.test(node.cik || "") &&
      typeof node.name === "string") || (node.kind === "legal_entity" && typeof node.legal_name === "string" &&
      node.legal_name.trim() && typeof (node.jurisdiction || "") === "string"));
  function parseEdge(row) {
    if (!row || !nodeValid(row.source) || !nodeValid(row.target) ||
        !["supplies", "manufactures_for", "owns", "competes_with"].includes(row.kind) ||
        !safeUrl(row.evidence_url) || typeof row.evidence_label !== "string" || !row.evidence_label.trim())
      throw new Error("invalid_relationship_candidate");
    if (!row.observed_at || typeof row.observed_at !== "string") throw new Error("observed_at_required");
    for (const value of [row.observed_at, row.valid_from, row.valid_until].filter(Boolean)) {
      const date = new Date(value); if (!Number.isFinite(date.valueOf()) || !/[zZ]|[+-]\d\d:\d\d$/.test(value))
        throw new Error("relationship_dates_require_timezone");
    }
    if (row.valid_from && row.valid_until && Date.parse(row.valid_from) >= Date.parse(row.valid_until))
      throw new Error("invalid_relationship_interval");
    const candidateId = row.candidate_id || row.edge_id;
    if (typeof candidateId !== "string" || !candidateId.trim()) throw new Error("candidate_id_required");
    return {...row, candidate_id:candidateId, evidence_url:safeUrl(row.evidence_url)};
  }
  // Candidate IDs alone are not evidence identities. Bind a decision to every
  // field that determines the reviewed relationship; changed evidence needs review.
  function nodeKey(node, evidenceUrl) {
    return node.kind === "issuer" ? ["issuer", node.cik, node.name] :
      ["legal_entity", node.legal_name, node.jurisdiction || "", node.identity_evidence_url || evidenceUrl];
  }
  function evidenceKey(edge) {
    return JSON.stringify([nodeKey(edge.source, edge.evidence_url),
      nodeKey(edge.target, edge.evidence_url), edge.kind, edge.evidence_url,
      edge.evidence_label, edge.observed_at, edge.valid_from || null,
      edge.valid_until || null, edge.weight ?? null]);
  }
  function reviewedDecision(row) {
    return ["confirmed", "rejected", "revoked"].includes(row.decision) &&
      typeof row.reviewer === "string" && row.reviewer.trim() &&
      typeof row.note === "string" && row.note.trim() &&
      typeof row.reviewed_at === "string" &&
      /(?:Z|[+-]\d\d:\d\d)$/i.test(row.reviewed_at) &&
      Number.isFinite(Date.parse(row.reviewed_at));
  }
  function decisionFor(edge) {
    const saved = decisions.get(edge.candidate_id);
    return saved && reviewedDecision(saved) && evidenceKey(saved) === evidenceKey(edge) ? saved : null;
  }
  function currentConfirmations() {
    return imported.edges.map(decisionFor).filter(item => item?.decision === "confirmed" && !item.candidate_id.startsWith("extracted-v2:"));
  }
  function savedDecisions() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (data?.format === "yelsky-disclosed-relationships-v1" && Array.isArray(data.decisions)) for (const item of data.decisions)
        try {
          const edge = parseEdge(item);
          if (reviewedDecision(edge)) decisions.set(edge.candidate_id, edge);
        } catch { /* Ignore malformed saved reviews without dropping valid entries. */ }
    } catch {}
  }
  function persist() {
    try {
      const rows = [...decisions.values()].slice(-MAX_ROWS);
      const payload = {format:"yelsky-disclosed-relationships-v1", decisions:rows};
      localStorage.setItem(KEY, JSON.stringify(payload));
    }
    catch { $("exposure-status").textContent = "Browser storage is unavailable. Decisions apply only to this tab."; }
  }
  function label(node) { return node.kind === "issuer" ? node.name + " · CIK " + node.cik : node.legal_name; }
  function throughDate(value) {
    const date = new Date(value);
    if (/T00:00(?::00(?:\.000)?)?(?:Z|\+00:00)$/.test(value)) date.setUTCDate(date.getUTCDate() - 1);
    return date.toISOString().slice(0, 10);
  }
  function focalCiks(edge) {
    return [edge.source, edge.target].filter(node => node.kind === "issuer").map(node => node.cik);
  }
  function renderFocals() {
    const select = $("exposure-focal"), prior = imported.focal;
    select.replaceChildren(new Option("Select an issuer", ""));
    const issuers = new Map();
    for (const edge of imported.edges) for (const node of [edge.source, edge.target])
      if (node.kind === "issuer") issuers.set(node.cik, node.name);
    for (const [cik, name] of issuers) select.add(new Option(name + " · CIK " + cik, cik));
    select.disabled = !issuers.size;
    if (issuers.has(prior)) select.value = prior;
    else if (issuers.size === 1) select.value = issuers.keys().next().value;
    imported.focal = select.value;
  }
  function renderCandidate() {
    const select = $("exposure-candidate"), prior = select.value;
    select.replaceChildren(new Option("Select a cited edge", ""));
    for (const edge of imported.edges) {
      const decision = decisionFor(edge)?.decision || "pending";
      select.add(new Option(label(edge.source) + " → " + label(edge.target) + " · " + edge.kind + " · " + decision,
        edge.candidate_id));
    }
    select.disabled = !imported.edges.length;
    if (imported.edges.some(edge => edge.candidate_id === prior)) select.value = prior;
    if (!select.value && imported.edges.length) select.value = imported.edges[0].candidate_id;
    renderEvidence(); renderGraph();
  }
  function card(title, content, url) {
    const box = document.createElement("article"); box.className = "exposure-card";
    const h = document.createElement("h3"); h.textContent = title; box.append(h);
    const p = document.createElement("p"); p.textContent = content; box.append(p);
    if (url) { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Open source filing"; box.append(a); }
    return box;
  }
  function renderEvidence() {
    const host = $("exposure-evidence"), id = $("exposure-candidate").value;
    host.replaceChildren();
    const edge = imported.edges.find(item => item.candidate_id === id);
    $("exposure-decision").hidden = !edge;
    if (!edge) { updateButtons(); return; }
    host.append(card("Source", edge.evidence_label + " · observed " + edge.observed_at,
      edge.evidence_url));
    host.append(card(edge.kind.replaceAll("_", " "), label(edge.source) + " → " + label(edge.target), null));
    const saved = decisionFor(edge) || {};
    $("exposure-reviewer").value = saved.reviewer || "";
    $("exposure-note").value = saved.note || "";
    $("exposure-attest").checked = false;
    updateButtons();
  }
  function renderGraph() {
    const host = $("exposure-edges"), section = $("exposure-graph");
    host.replaceChildren();
    const confirmed = imported.edges.filter(edge =>
      decisionFor(edge)?.decision === "confirmed");
    const focal = imported.focal;
    const direct = confirmed.filter(edge => focalCiks(edge).includes(focal));
    // Match the private graph's evidence-scoped legal-party identity; equal
    // names alone are not a reviewed identity association.
    const nodeId = (node, edge) => JSON.stringify(node.kind === "issuer" ?
      ["issuer", node.cik] : ["legal_entity", node.legal_name.trim().replace(/\s+/g, " ").toLowerCase(),
      (node.jurisdiction || "").trim().toUpperCase(), node.identity_evidence_url || edge.evidence_url]);
    const connectedNodes = new Set(direct.flatMap(edge => [nodeId(edge.source, edge), nodeId(edge.target, edge)]));
    const shown = confirmed.filter(edge => direct.includes(edge) ||
      connectedNodes.has(nodeId(edge.source, edge)) || connectedNodes.has(nodeId(edge.target, edge)));
    section.hidden = !focal || !shown.length;
    for (const edge of shown) {
      const box = document.createElement("article"); box.className = "exposure-edge";
      const h = document.createElement("h3"); h.textContent = edge.kind.replaceAll("_", " "); box.append(h);
      const p = document.createElement("p");
      const source = document.createElement("strong"); source.textContent = label(edge.source);
      const arrow = document.createElement("span"); arrow.className = "edge-arrow"; arrow.textContent = " → ";
      const target = document.createElement("strong"); target.textContent = label(edge.target);
      p.append(source, arrow, target); box.append(p);
      const date = document.createElement("p"); date.className = "val-note";
      date.textContent = "Effective " + (edge.valid_from ? edge.valid_from.slice(0, 10) : "from unknown") + " through " +
        (edge.valid_until ? throughDate(edge.valid_until) : "unknown end") +
        " · observed " + edge.observed_at + " · reviewed by " + decisionFor(edge).reviewer;
      box.append(date);
      const a = document.createElement("a"); a.href = edge.evidence_url; a.target = "_blank";
      a.rel = "noopener noreferrer"; a.textContent = edge.evidence_label; box.append(a);
      host.append(box);
    }
  }
  function updateButtons() {
    const ready = $("exposure-reviewer").value.trim() && $("exposure-note").value.trim() && $("exposure-attest").checked;
    const edge = imported.edges.find(item => item.candidate_id === $("exposure-candidate").value);
    const status = edge && decisionFor(edge)?.decision;
    $("exposure-confirm").disabled = !ready || !edge || status === "confirmed";
    $("exposure-reject").disabled = !ready || !edge || status === "rejected";
    $("exposure-export").disabled = !currentConfirmations().length;
    $("exposure-handoff").disabled = !journal.length;
    $("exposure-revoke").disabled = !ready || !edge || status !== "confirmed";
  }
  function decide(decision) {
    const edge = imported.edges.find(item => item.candidate_id === $("exposure-candidate").value);
    if (!edge || !$("exposure-attest").checked ||
        !$("exposure-reviewer").value.trim() || !$("exposure-note").value.trim()) return;
    if (journal.length >= MAX_ROWS) {
      $("exposure-status").textContent = "Session history limit reached. Export your handoff before starting a new session."; return;
    }
    const reviewed = {...edge, decision, reviewer:$("exposure-reviewer").value.trim(),
      note:$("exposure-note").value.trim(), reviewed_at:new Date().toISOString()};
    const eventId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
    // Copy only the reviewed fields, never arbitrary fields from imported JSON.
    const event = {event_id:eventId, candidate_id:edge.candidate_id,
      source:edge.source, target:edge.target, kind:edge.kind, evidence_url:edge.evidence_url,
      evidence_label:edge.evidence_label, observed_at:edge.observed_at,
      valid_from:edge.valid_from || null, valid_until:edge.valid_until || null,
      weight:edge.weight ?? null, decision, reviewer:reviewed.reviewer, note:reviewed.note,
      reviewed_at:reviewed.reviewed_at};
    // Do not accept new node metadata or embedded private fields into handoffs.
    for (const side of ["source","target"]) {
      const node = event[side];
      event[side] = node.kind === "issuer" ? {kind:node.kind,cik:node.cik,name:node.name} :
        {kind:node.kind,legal_name:node.legal_name,jurisdiction:node.jurisdiction || "",
          identity_evidence_url:node.identity_evidence_url || edge.evidence_url};
    }
    const next = [...journal,event];
    if (new TextEncoder().encode(JSON.stringify({format:"yelsky-relationship-review-handoff-v2",events:next})).length > MAX_BYTES) {
      $("exposure-status").textContent = "Handoff size limit reached. Export before starting a new session."; return;
    }
    journal.push(event);
    decisions.set(edge.candidate_id, reviewed);
    persist(); renderCandidate();
    $("exposure-status").textContent = decision === "confirmed" ?
      (edge.candidate_id.startsWith("extracted-v2:") ? "Relationship confirmed locally. Export the session handoff for strict private operator review." : "Relationship confirmed locally. Export the ledger to apply it to the private database.") :
      decision === "revoked" ? "Relationship review revoked locally; export the handoff for private operator review." :
      "Relationship rejected locally and excluded from the graph.";
  }
  $("exposure-import").addEventListener("change", async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      if (file.size > MAX_BYTES) throw new Error("file_size_limit");
      const data = JSON.parse(await file.text());
      if (!data || data.format !== "yelsky-disclosed-relationships-v1") throw new Error("invalid_relationship_file");
      const rows = data.candidates || data.decisions;
      if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) throw new Error("invalid_relationship_rows");
      const edges = rows.map(parseEdge);
      if (new Set(edges.map(edge => edge.candidate_id)).size !== edges.length) throw new Error("duplicate_candidate_id");
      // Only a decision ledger (not a candidate file) can restore prior reviews.
      // A local decision, including rejection, takes precedence over a reimport.
      if (!Array.isArray(data.candidates) && Array.isArray(data.decisions)) {
        for (const edge of edges)
          if (reviewedDecision(edge) && !decisions.has(edge.candidate_id))
            decisions.set(edge.candidate_id, edge);
        persist();
      }
      imported.edges = edges;
      renderFocals(); renderCandidate();
      $("exposure-status").textContent = "Loaded " + imported.edges.length + " cited relationship candidates. None were added to the graph until confirmed.";
      updateButtons();
    } catch (error) { imported.edges = []; renderFocals(); renderCandidate(); updateButtons();
      $("exposure-status").textContent = "Could not import relationship file: " + error.message; }
    event.target.value = "";
  });
  $("exposure-candidate").addEventListener("change", renderEvidence);
  $("exposure-focal").addEventListener("change", event => { imported.focal = event.target.value; renderGraph(); });
  for (const id of ["exposure-reviewer", "exposure-note", "exposure-attest"])
    $(id).addEventListener("input", updateButtons);
  $("exposure-attest").addEventListener("change", updateButtons);
  $("exposure-confirm").addEventListener("click", () => decide("confirmed"));
  $("exposure-reject").addEventListener("click", () => decide("rejected"));
  $("exposure-revoke").addEventListener("click", () => { if (!$("exposure-revoke").disabled) decide("revoked"); });
  $("exposure-handoff").addEventListener("click", () => {
    if (!journal.length) return;
    const payload = {format:"yelsky-relationship-review-handoff-v2",events:journal};
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], {type:"application/json"}));
    const link = document.createElement("a"); link.href=url; link.download="yelsky-relationship-review-handoff.json";
    link.click(); URL.revokeObjectURL(url);
  });
  $("exposure-clear").addEventListener("click", () => {
    imported.edges = []; imported.focal = ""; decisions.clear();
    journal.length = 0; // Explicit clear discards the local handoff, not private history.
    try { localStorage.removeItem(KEY); } catch {}
    renderFocals(); renderCandidate(); $("exposure-status").textContent = "Imported relationship queue and browser decisions cleared.";
    $("exposure-reviewer").value = ""; $("exposure-note").value = ""; $("exposure-attest").checked = false;
  });
  $("exposure-export").addEventListener("click", () => {
    const confirmed = currentConfirmations();
    if (!confirmed.length) return;
    const payload = {format:"yelsky-disclosed-relationships-v1", decisions:confirmed};
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = "yelsky-disclosed-relationships.json"; link.click(); URL.revokeObjectURL(url);
  });
  savedDecisions();
})();
