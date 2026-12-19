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
    if (typeof value !== "string" || !/^https:\/\//i.test(value) || /[\s\\]/.test(value)) return null;
    try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
    catch { return null; }
  };
  const nodeValid = node => node && ((node.kind === "issuer" && typeof node.cik === "string" && /^\d{10}$/.test(node.cik || "") &&
      typeof node.name === "string" && node.name.trim()) || (node.kind === "legal_entity" && typeof node.legal_name === "string" &&
      node.legal_name.trim() && typeof (node.jurisdiction || "") === "string" &&
      (!node.identity_evidence_url || safeUrl(node.identity_evidence_url))));
  function day(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value)
      throw new Error("Use a valid calendar date.");
    return value;
  }
  function instant(value) {
    if (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-]\d\d:\d\d)$/i.test(value) ||
        !Number.isFinite(Date.parse(value))) throw new Error("Use a dated observation with a timezone.");
    day(value.slice(0,10));
    return Date.parse(value);
  }
  function nodeId(node, edge) {
    // A name match alone cannot join two legal parties across filings.
    return JSON.stringify(node.kind === "issuer" ? ["issuer", node.cik] :
      ["legal_entity", node.legal_name.trim().replace(/\s+/g, " ").toLowerCase(),
       (node.jurisdiction || "").trim().toUpperCase(), node.identity_evidence_url || edge.evidence_url]);
  }
  function eligible(edge, cutoff, reviewedThrough) {
    return edge.decision === "confirmed" && reviewedDecision(edge) &&
      instant(edge.observed_at) <= cutoff && instant(edge.reviewed_at) <= reviewedThrough &&
      instant(edge.reviewed_at) >= instant(edge.observed_at) &&
      (!edge.valid_from || instant(edge.valid_from) <= cutoff) &&
      (!edge.valid_until || instant(edge.valid_until) > cutoff);
  }
  // One shortest cited route per displayed edge. Reverse traversal never reverses
  // the underlying assertion. The graph contains only currently confirmed records.
  function snapshot(rows, {focal, cutoff, reviewedThrough, direction, depth, kind}) {
    if (!Number.isFinite(cutoff) || !Number.isFinite(reviewedThrough) ||
        !["both","in","out"].includes(direction) || !Number.isInteger(depth) || depth < 1 || depth > 5)
      throw new Error("Check graph dates, direction and depth.");
    const links = new Map(), seen = new Set(), paths = new Map();
    function add(from,to,edge) {
      if (!links.has(from)) links.set(from,[]);
      links.get(from).push({to,edge});
    }
    for (const edge of rows) {
      if (!eligible(edge,cutoff,reviewedThrough) || (kind && edge.kind !== kind)) continue;
      const source = nodeId(edge.source,edge), target = nodeId(edge.target,edge);
      if (direction !== "in") add(source,target,edge);
      if (direction !== "out") add(target,source,edge);
    }
    const first = JSON.stringify(["issuer", focal]);
    const queue = [{id:first, path:[]}];
    seen.add(first);
    for (const {id,path} of queue) {
      if (path.length >= depth) continue;
      for (const {to,edge} of links.get(id) || []) {
        if (paths.has(edge.candidate_id)) continue;
        const next = [...path, edge];
        paths.set(edge.candidate_id, next);
        if (!seen.has(to)) { seen.add(to); queue.push({id:to,path:next}); }
      }
    }
    return paths;
  }

  // A single currency, scope, unit and period apply to both cited values.
  // Use decimal integers through the final rounding to basis points.
  function dependency(edge, values, cutoff, reviewedThrough) {
    if (!eligible(edge,cutoff,reviewedThrough) || !["supplies","manufactures_for"].includes(edge.kind))
      throw new Error("Select a confirmed supply relationship within the snapshot.");
    const revenue = values.metric === "revenue";
    if (!revenue && values.metric !== "procurement") throw new Error("Select a dependency measure.");
    if (!values.attest || !values.scope.trim() || !values.basis.trim() ||
        !/^[A-Z]{3}$/.test(values.currency) || !safeUrl(values.partUrl) || !safeUrl(values.totalUrl) ||
        !values.partRef.trim() || !values.totalRef.trim())
      throw new Error("Confirm a common period, scope and currency and cite both reported amounts.");
    const start = day(values.start), end = day(values.end);
    if (start > end || Date.parse(end) > cutoff ||
        (edge.valid_from && instant(edge.valid_from) >= Date.parse(end) + 86400000) ||
        (edge.valid_until && instant(edge.valid_until) <= Date.parse(start)))
      throw new Error("Check period order, relationship dates and cutoff.");
    for (const date of [day(values.partDate), day(values.totalDate)]) {
      if (date < end || Date.parse(date) > cutoff) throw new Error("Check both disclosure dates against the period and cutoff.");
    }
    function amount(text) {
      if (!/^\d{1,30}(?:\.\d{1,12})?$/.test(text)) throw new Error("Use nonnegative decimal amounts in matching units.");
      const [units, fraction=""] = text.split(".");
      return BigInt(units + fraction.padEnd(12,"0"));
    }
    const part = amount(values.part), total = amount(values.total);
    if (!total || part > total) throw new Error("Require a positive total at least as large as the reported part.");
    const bp = (part * 20000n + total) / (2n * total);
    return {reporter:revenue ? edge.source : edge.target, counterparty:revenue ? edge.target : edge.source,
      percent:part && bp === 0n ? "<0.01%" : part < total && bp === 10000n ? ">99.99%" :
        String(bp/100n) + "." + String(bp%100n).padStart(2,"0") + "%"};
  }
  function parseEdge(row) {
    if (!row || !nodeValid(row.source) || !nodeValid(row.target) ||
        !["supplies", "manufactures_for", "owns", "competes_with"].includes(row.kind) ||
        !safeUrl(row.evidence_url) || typeof row.evidence_label !== "string" || !row.evidence_label.trim())
      throw new Error("invalid_relationship_candidate");
    if (!row.observed_at || typeof row.observed_at !== "string") throw new Error("observed_at_required");
    instant(row.observed_at);
    for (const value of [row.valid_from, row.valid_until]) if (value != null) instant(value);
    if (nodeId(row.source,row) === nodeId(row.target,row)) throw new Error("Choose distinct parties.");
    if (row.weight != null && (!Number.isFinite(row.weight) || row.weight < 0 || row.weight > 1))
      throw new Error("Invalid relationship weight.");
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
    try { if (instant(row.reviewed_at) < instant(row.observed_at)) return false; }
    catch { return false; }
    return ["confirmed", "rejected", "revoked"].includes(row.decision) &&
      typeof row.reviewer === "string" && row.reviewer.trim() &&
      typeof row.note === "string" && !!row.note.trim();
  }
  // Mirrors the cited candidate files in docs/blueprint/examples. No pre-approved edges.
  const filingQueue = [
    {
      candidate_id: "cummins-paccar-customer-fy2025-10k",
      source: {"kind": "issuer", "cik": "0000026172", "name": "Cummins Inc."},
      target: {"kind": "issuer", "cik": "0000075362", "name": "PACCAR Inc"},
      kind: "supplies",
      evidence_url: "https://www.sec.gov/Archives/edgar/data/26172/000002617226000009/cmi-20251231.htm",
      evidence_label: "FY2025 Form 10-K, Item 1 customer discussion and financial statement segment disclosures: named customer and engine/system supply agreements; FY2025 share of consolidated net sales 13%",
      observed_at: "2026-02-10T20:11:40Z",
      valid_from: null,
      valid_until: null,
      weight: null
    },
    {
      candidate_id: "lucid-group-lucid-usa-subsidiary-ex21-2025",
      source: {"kind": "issuer", "cik": "0001811210", "name": "Lucid Group, Inc."},
      target: {"kind": "legal_entity", "legal_name": "Lucid USA, Inc.", "jurisdiction": "US-DE", "identity_evidence_url": "https://www.sec.gov/Archives/edgar/data/1811210/000162828026011053/fy25form10-kxex211.htm"},
      kind: "owns",
      evidence_url: "https://www.sec.gov/Archives/edgar/data/1811210/000162828026011053/fy25form10-kxex211.htm",
      evidence_label: "Exhibit 21.1 — significant subsidiaries as of 2025-12-31",
      observed_at: "2026-02-25T00:00:00Z",
      valid_from: "2025-12-31T00:00:00Z"
    },
    {
      candidate_id: "panasonic-pidsa-supplies-lucid-usa-battery-cells-2024",
      source: {"kind": "legal_entity", "legal_name": "Panasonic Corporation of North America d/b/a Panasonic Industrial Devices Sales Company of America", "jurisdiction": "US-NJ", "identity_evidence_url": "https://www.sec.gov/Archives/edgar/data/1811210/000162828024046263/q3fy2410q-ex101.htm"},
      target: {"kind": "legal_entity", "legal_name": "Lucid USA, Inc.", "jurisdiction": "US-DE", "identity_evidence_url": "https://www.sec.gov/Archives/edgar/data/1811210/000162828026011053/fy25form10-kxex211.htm"},
      kind: "supplies",
      evidence_url: "https://www.sec.gov/Archives/edgar/data/1811210/000162828024046263/q3fy2410q-ex101.htm",
      evidence_label: "Exhibit 10.1 — Production Pricing Agreement identifying seller, goods and delivery location",
      observed_at: "2024-11-07T00:00:00Z",
      valid_from: "2024-10-01T00:00:00Z",
      valid_until: "2027-01-01T00:00:00Z"
    },
    {
      candidate_id: "solesence-supplies-basf-customer-fy2025",
      source: {"kind": "issuer", "cik": "0000883107", "name": "Solesence, Inc."},
      target: {"kind": "legal_entity", "legal_name": "BASF Corporation", "identity_evidence_url": "https://www.sec.gov/Archives/edgar/data/883107/000199937126007345/slsn-10k_123125.htm"},
      kind: "supplies",
      evidence_url: "https://www.sec.gov/Archives/edgar/data/883107/000199937126007345/slsn-10k_123125.htm",
      evidence_label: "2025 Form 10-K, Significant Customers: BASF identified as third-largest customer; current exclusive supply agreements disclosed",
      observed_at: "2026-03-31T16:52:00Z"
    },
  ];
  if (typeof document === "undefined") {
    module.exports = {parseEdge, reviewedDecision, snapshot, dependency, filingQueue, evidenceKey};
    return;
  }
  function decisionFor(edge) {
    const saved = decisions.get(edge.candidate_id);
    return saved && reviewedDecision(saved) && instant(saved.reviewed_at) <= Date.now() &&
      evidenceKey(saved) === evidenceKey(edge) ? saved : null;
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
  function element(tag, text, classes) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (classes) el.className = classes;
    return el;
  }
  function action(parent, title, run) {
    const button = element("button",title,"btn secondary");
    button.type = "button";
    button.addEventListener("click",run);
    parent.append(button);
    return button;
  }
  function field(grid, title, options, limit = 200) {
    const wrap = element("label",title);
    const control = element(Array.isArray(options) ? "select" : "input");
    control.autocomplete = "off";
    if (Array.isArray(options)) {
      for (const [value,name] of options) control.add(new Option(name,value));
    } else {
      control.type = options || "text";
      control.maxLength = limit;
    }
    wrap.append(control);
    grid.append(wrap);
    return control;
  }
  function citation(parent, title, url) {
    const a = element("a",title);
    a.href = safeUrl(url);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    parent.append(a);
  }
  function loadQueue(rows) {
    const pending = new Map(imported.edges.map(e => [e.candidate_id,e]));
    for (const row of rows) {
      if (pending.has(row.candidate_id) && evidenceKey(pending.get(row.candidate_id)) !== evidenceKey(row)) {
        $("exposure-status").textContent = "A candidate has different evidence. Review or clear the current queue first.";
        return;
      }
      pending.set(row.candidate_id, row);
    }
    if (pending.size > MAX_ROWS) {
      $("exposure-status").textContent = "Queue limit reached. Export before clearing.";
      return;
    }
    imported.edges = [...pending.values()];
    imported.focal ||= focalCiks(imported.edges[0])[0] || "";
    renderFocals();
    renderCandidate();
    $("exposure-status").textContent = pending.size + " cited records in this browser. Check each source before confirming.";
  }
  const actions = element("div",null,"terminal-actions");
  const status = $("exposure-status");
  status.before(actions);
  action(actions,"Review four SEC disclosures",() => loadQueue(filingQueue.map(parseEdge)));
  const reopen = action(actions,"Reopen browser reviews",() => loadQueue([...decisions.values()]));
  const intro = $("exposure-import").closest(".panel-toolbar")?.querySelector(".val-note");
  if (intro) {
    const download = intro.querySelector("a[download]");
    intro.textContent = "Review filing references or import your own queue. Decisions stay in this browser until cleared. A citation alone never creates a confirmed edge. ";
    if (download) {
      const lucid = {format:"yelsky-disclosed-relationships-v1", candidates:filingQueue.slice(1,3)};
      download.href = URL.createObjectURL(new Blob([JSON.stringify(lucid)], {type:"application/json"}));
      download.download = "lucid-relationship-candidates.json";
      intro.append(download);
    }
  }
  status.textContent = "Choose a review source. The candidate queue includes all dates.";
  $("exposure-clear").textContent = "Clear queue and browser reviews";
  const filters = element("section");
  $("exposure-graph").before(filters);
  filters.append(element("h2","Relationship snapshot"));
  const grid = element("div",null,"scan-grid");
  const asOf = field(grid,"Graph through UTC","date");
  asOf.value = asOf.max = new Date().toISOString().slice(0,10);
  const mode = field(grid,"Review cutoff",[["then","Reviewed by graph date"],["now","Current reviews of past evidence"]]);
  const direction = field(grid,"Traverse",[["both","Both directions"],["out","Outgoing only"],["in","Incoming only"]]);
  const kind = field(grid,"Relationship",[["","All types"],["supplies","Supplies"],["manufactures_for","Manufactures for"],
    ["owns","Owns"],["competes_with","Competes with"]]);
  const depth = field(grid,"Maximum hops", [1,2,3,4,5].map(n => [n,String(n)]));
  depth.value = "2";
  const summary = element("p",null,"val-note");
  summary.setAttribute("role","status");
  filters.append(grid,summary,element("p",
    "Graph only · UTC day end or now, whichever is earlier. Rejected and revoked records remain excluded. Unknown effective dates do not establish continuing activity. Paths do not imply control or financial exposure.","val-note"));
  grid.addEventListener("input",renderGraph);
  function settings() {
    const now = Date.now();
    const end = Date.parse(day(asOf.value)) + 86400000 - 1;
    if (end - now >= 86400000) throw new Error("Choose a graph date no later than today.");
    const cutoff = Math.min(end,now);
    return {focal:imported.focal, cutoff, reviewedThrough:mode.value === "now" ? now : cutoff,
      direction:direction.value, depth:Number(depth.value), kind:kind.value};
  }
  const worksheet = element("section");
  worksheet.id = "exposure-dependency";
  $("exposure-graph").append(worksheet);
  function dependencyPanel(edge) {
    const form = element("section");
    form.append(element("h3",label(edge.source) + " → " + label(edge.target)),
      element("p",edge.evidence_label),
      element("p","Enter both figures in whole currency units for the same reporting period. Private inputs last only until this view changes. No FX conversion, aggregation or graph weights.","val-note"));
    const inputs = element("div",null,"scan-grid");
    const fields = {
      metric:field(inputs,"Reporting side",[["revenue","Supplier revenue"],["procurement","Buyer procurement"]]),
      start:field(inputs,"Period start","date"),
      end:field(inputs,"Period end","date"),
      currency:field(inputs,"Currency code","text",3),
      scope:field(inputs,"Reporting scope"),
      basis:field(inputs,"Denominator basis"),
      part:field(inputs,"Sales to buyer","text",43),
      partDate:field(inputs,"Part disclosed UTC","date"),
      partUrl:field(inputs,"Part source URL","url",2048),
      partRef:field(inputs,"Part filing location"),
      total:field(inputs,"Supplier revenue","text",43),
      totalDate:field(inputs,"Total disclosed UTC","date"),
      totalUrl:field(inputs,"Total source URL","url",2048),
      totalRef:field(inputs,"Total filing location")
    };
    const check = element("div",null,"scan-checks");
    const attest = field(check,"I checked the parties, period, basis, scope, currency and both filing locations.","checkbox");
    const result = element("p");
    result.setAttribute("role","status");
    form.append(inputs,check);
    form.addEventListener("input",event => {
      result.replaceChildren();
      if (event.target !== attest) attest.checked = false;
      if (event.target === fields.metric) {
        for (const control of Object.values(fields)) if (control !== fields.metric) control.value = "";
        const revenue = fields.metric.value === "revenue";
        fields.part.parentElement.firstChild.data = revenue ? "Sales to buyer" : "Purchases from supplier";
        fields.total.parentElement.firstChild.data = revenue ? "Supplier revenue" : "Buyer qualifying cost";
      }
    });
    action(form,"Calculate reviewed share",() => {
      result.replaceChildren();
      try {
        const input = Object.fromEntries(Object.entries(fields).map(([k,c]) => [k,c.value.trim()]));
        const {cutoff,reviewedThrough} = settings();
        const {percent,reporter,counterparty} = dependency(edge,{...input,attest:attest.checked},cutoff,reviewedThrough);
        result.textContent = label(reporter) + " · " + input.metric + " dependency on " + label(counterparty) +
          " · " + percent + " · " + input.part + " / " + input.total + " " + input.currency +
          " · " + input.start + " to " + input.end + " · " + input.scope + " · " + input.basis + " · ";
        citation(result,input.partRef + " (" + input.partDate + ")",input.partUrl);
        result.append(" / ");
        citation(result,input.totalRef + " (" + input.totalDate + ")",input.totalUrl);
      } catch (error) { result.textContent = error.message; }
    });
    action(form,"Clear worksheet",() => worksheet.replaceChildren());
    form.append(result);
    worksheet.replaceChildren(form);
    fields.metric.focus();
    form.scrollIntoView({block:"nearest"});
  }
  function renderGraph() {
    const host = $("exposure-edges"), section = $("exposure-graph");
    host.replaceChildren();
    worksheet.replaceChildren();
    section.hidden = true;
    if (!imported.focal) { summary.textContent = "Choose a focal issuer to trace reviewed evidence."; return; }
    let paths;
    try { paths = snapshot(imported.edges.map(decisionFor).filter(Boolean),settings()); }
    catch (error) { summary.textContent = error.message; return; }
    summary.textContent = paths.size + " cited relationships · " + asOf.value +
      (mode.value === "now" ? " · Retrospective using current reviews" : " · Reviewed by cutoff");
    section.hidden = !paths.size;
    for (const path of paths.values()) {
      const edge = path.at(-1);
      const box = element("article",null,"exposure-edge");
      const h = element("h3","Hop " + path.length + " · " + edge.kind.replaceAll("_"," "));
      box.append(h);
      const p = element("p");
      p.append(element("strong",label(edge.source)),element("span"," → ","edge-arrow"),element("strong",label(edge.target)));
      box.append(p, element("p","Effective from " + (edge.valid_from || "unknown") + " · Ends before " +
        (edge.valid_until || "unknown") + " · Observed " + edge.observed_at + " · Reviewed " +
        edge.reviewed_at + " by " + edge.reviewer,"val-note"));
      citation(box,edge.evidence_label,edge.evidence_url);
      if (path.length > 1) {
        const trace = element("details"), list = element("ol");
        trace.append(element("summary","Trace cited path"),list);
        for (const step of path) {
          const item = element("li",label(step.source) + " " + step.kind.replaceAll("_"," ") + " " + label(step.target) + " · ");
          citation(item,step.evidence_label,step.evidence_url);
          list.append(item);
        }
        box.append(trace);
      }
      if (["supplies","manufactures_for"].includes(edge.kind)) {
        const tools = element("div",null,"terminal-actions");
        action(tools,"Review dependency",() => dependencyPanel(edge));
        box.append(tools);
      }
      host.append(box);
    }
  }
  function updateButtons() {
    reopen.disabled = !decisions.size;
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
    if (instant(edge.observed_at) > Date.now()) {
      $("exposure-status").textContent = "Cannot review a future observation.";
      return;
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
  $("exposure-candidate").addEventListener("change", () => {
    worksheet.replaceChildren();
    renderEvidence();
  });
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
  renderFocals();
  updateButtons();
})();
