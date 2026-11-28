/* Local review and display only. No relationship is inferred or uploaded automatically. */
{
  const $ = id => document.getElementById(id);
  const KEY = "yelsky.disclosed-relationship-review.v1";
  const MAX_BYTES = 1_000_000, MAX_ROWS = 1000;
  const imported = { edges: [], focal: "" };
  const decisions = new Map();
  const safeUrl = value => {
    try { const url = new URL(value); return url.protocol === "https:" ? url.href : null; }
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
  function savedDecisions() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (data?.format === "yelsky-disclosed-relationships-v1" && Array.isArray(data.decisions)) for (const item of data.decisions)
        if (item && typeof item.candidate_id === "string" && ["confirmed", "rejected"].includes(item.decision))
          decisions.set(item.candidate_id, item);
    } catch {}
  }
  function persist() {
    try {
      const rows = [...decisions.values()].slice(-MAX_ROWS);
      const payload = {format:"yelsky-disclosed-relationships-v1", decisions:rows.filter(item => item.decision === "confirmed")};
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
      const decision = decisions.get(edge.candidate_id)?.decision || edge.decision || "pending";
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
    if (!edge) return;
    host.append(card("Source", edge.evidence_label + " · observed " + edge.observed_at,
      edge.evidence_url));
    host.append(card(edge.kind.replaceAll("_", " "), label(edge.source) + " → " + label(edge.target), null));
    const saved = decisions.get(id) || edge;
    $("exposure-reviewer").value = saved.reviewer || "";
    $("exposure-note").value = saved.note || "";
    $("exposure-attest").checked = false;
    updateButtons();
  }
  function renderGraph() {
    const host = $("exposure-edges"), section = $("exposure-graph");
    host.replaceChildren();
    const confirmed = imported.edges.filter(edge =>
      (decisions.get(edge.candidate_id)?.decision || edge.decision) === "confirmed");
    const focal = imported.focal;
    const direct = confirmed.filter(edge => focalCiks(edge).includes(focal));
    const nodeId = node => node.kind === "issuer" ? "issuer:" + node.cik :
      "legal:" + node.legal_name.trim().toLocaleLowerCase() + "|" + (node.jurisdiction || "").toUpperCase();
    const connectedNodes = new Set(direct.flatMap(edge => [nodeId(edge.source), nodeId(edge.target)]));
    const shown = confirmed.filter(edge => direct.includes(edge) ||
      connectedNodes.has(nodeId(edge.source)) || connectedNodes.has(nodeId(edge.target)));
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
        (edge.valid_until ? throughDate(edge.valid_until) : "open-ended") +
        " · observed " + edge.observed_at + " · reviewed by " + (decisions.get(edge.candidate_id)?.reviewer || edge.reviewer);
      box.append(date);
      const a = document.createElement("a"); a.href = edge.evidence_url; a.target = "_blank";
      a.rel = "noopener noreferrer"; a.textContent = edge.evidence_label; box.append(a);
      host.append(box);
    }
  }
  function updateButtons() {
    const ready = $("exposure-reviewer").value.trim() && $("exposure-note").value.trim() && $("exposure-attest").checked;
    const edge = imported.edges.find(item => item.candidate_id === $("exposure-candidate").value);
    const status = edge && (decisions.get(edge.candidate_id)?.decision || edge.decision);
    $("exposure-confirm").disabled = !ready || !edge || status === "confirmed";
    $("exposure-reject").disabled = !ready || !edge || status === "rejected";
    $("exposure-export").disabled = ![...decisions.values()].some(item => item.decision === "confirmed");
  }
  function decide(decision) {
    const edge = imported.edges.find(item => item.candidate_id === $("exposure-candidate").value);
    if (!edge) return;
    decisions.set(edge.candidate_id, {...edge, decision, reviewer:$("exposure-reviewer").value.trim(),
      note:$("exposure-note").value.trim(), reviewed_at:new Date().toISOString()});
    persist(); renderCandidate();
    $("exposure-status").textContent = decision === "confirmed" ?
      "Relationship confirmed locally. Export the ledger to apply it to the private database." :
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
      imported.edges = rows.map(parseEdge);
      if (new Set(imported.edges.map(edge => edge.candidate_id)).size !== imported.edges.length) throw new Error("duplicate_candidate_id");
      if (Array.isArray(data.decisions)) for (const row of data.decisions)
        if (["confirmed", "rejected"].includes(row.decision) && row.reviewer && row.note && row.reviewed_at)
          decisions.set(row.candidate_id, row);
      renderFocals(); renderCandidate();
      $("exposure-status").textContent = "Loaded " + imported.edges.length + " cited relationship candidates. None were added to the graph until confirmed.";
      updateButtons();
    } catch (error) { imported.edges = []; renderFocals(); renderCandidate();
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
  $("exposure-clear").addEventListener("click", () => {
    imported.edges = []; imported.focal = ""; decisions.clear();
    try { localStorage.removeItem(KEY); } catch {}
    renderFocals(); renderCandidate(); $("exposure-status").textContent = "Imported relationship queue and browser decisions cleared.";
    $("exposure-reviewer").value = ""; $("exposure-note").value = ""; $("exposure-attest").checked = false;
  });
  $("exposure-export").addEventListener("click", () => {
    const confirmed = [...decisions.values()].filter(item => item.decision === "confirmed");
    const payload = {format:"yelsky-disclosed-relationships-v1", decisions:confirmed};
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = "yelsky-disclosed-relationships.json"; link.click(); URL.revokeObjectURL(url);
  });
  savedDecisions();
}
