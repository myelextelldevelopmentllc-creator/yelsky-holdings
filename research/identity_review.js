const GLEIF_REVIEW_KEY = "yelsky.gleif.review.v1";
let gleifReviewSnapshot = null;

function identityEl(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function identityReviewRecords() {
  try {
    const rows = JSON.parse(localStorage.getItem(GLEIF_REVIEW_KEY) || "[]");
    return Array.isArray(rows) ? rows.filter((row) => row && typeof row === "object") : [];
  } catch {
    return [];
  }
}

function saveIdentityReviewRecords(rows) {
  localStorage.setItem(GLEIF_REVIEW_KEY, JSON.stringify(rows));
}

function identityLabel(row) {
  return row.ticker + " · " + row.name + " · CIK " + row.cik;
}

function populateIdentityIssuerSelect() {
  const select = document.getElementById("identity-issuer");
  select.replaceChildren(new Option("Select an issuer for comparison", ""));
  for (const row of [...report.rows].sort((a, b) =>
    (a.name + a.ticker).localeCompare(b.name + b.ticker),
  )) {
    const option = new Option(identityLabel(row), securityKey(row));
    select.append(option);
  }
  select.disabled = report.rows.length === 0;
}

function validateIdentitySnapshot(value) {
  if (!value || value.source !== "GLEIF" || !Array.isArray(value.candidates) ||
      value.candidates.length > 100 || typeof value.retrieved_at !== "string")
    throw Error("This is not a valid bounded GLEIF candidate snapshot.");
  const seen = new Set();
  for (const candidate of value.candidates) {
    if (!candidate || !/^[a-f0-9]{64}$/.test(candidate.candidate_id || "") ||
        !/^[A-Z0-9]{20}$/.test(candidate.lei || "") ||
        typeof candidate.legal_name !== "string" || !candidate.legal_name.trim() ||
        typeof candidate.query !== "string" || typeof candidate.retrieved_at !== "string")
      throw Error("A candidate is missing a valid ID, LEI, legal name, query, or timestamp.");
    if (seen.has(candidate.candidate_id)) throw Error("Duplicate candidate IDs are not allowed.");
    seen.add(candidate.candidate_id);
  }
  return value;
}

function selectedIdentityCandidate() {
  const id = document.getElementById("identity-candidate").value;
  return gleifReviewSnapshot?.candidates.find((item) => item.candidate_id === id) || null;
}

function selectedIdentityIssuer() {
  const key = document.getElementById("identity-issuer").value;
  return report.rows.find((row) => securityKey(row) === key) || null;
}

function appendIdentityEvidence(candidate, issuer) {
  const host = document.getElementById("identity-evidence");
  host.replaceChildren();
  const decision = document.getElementById("identity-decision");
  decision.hidden = !(candidate && issuer);
  document.getElementById("identity-confirm").disabled = true;
  document.getElementById("identity-reject").disabled = true;
  if (!candidate || !issuer) return;

  const existing = identityReviewRecords().find((item) => item.candidate_id === candidate.candidate_id);
  const comparison = identityEl("article", null, "identity-comparison health-card");
  comparison.append(identityEl("h3", "GLEIF legal entity"),
    identityEl("p", candidate.legal_name, "identity-name"),
    identityEl("p", "LEI " + candidate.lei),
    identityEl("p", "Jurisdiction " + (candidate.jurisdiction || "Not supplied")),
    identityEl("p", "Entity status " + (candidate.entity_status || "Not supplied")),
    identityEl("p", "Registration status " + (candidate.registration_status || "Not supplied")),
    identityEl("p", "Search query: “" + candidate.query + "” · retrieved " + candidate.retrieved_at));
  const issuerCard = identityEl("article", null, "identity-comparison health-card");
  issuerCard.append(identityEl("h3", "YELSKY SEC issuer"),
    identityEl("p", issuer.name, "identity-name"),
    identityEl("p", issuer.ticker + " · " + issuer.exchange),
    identityEl("p", "CIK " + issuer.cik),
    identityEl("p", "Name resemblance is shown for review only; it is not identity evidence."));
  const filing = issuer.quarterly_filing || {};
  const evidence = identityEl("section", null, "identity-filing");
  evidence.append(identityEl("h3", "Available SEC filing evidence"));
  if (filing.status === "available" && typeof filing.source_url === "string" && filing.source_url.startsWith("https://www.sec.gov/")) {
    const link = identityEl("a", "Open " + filing.form + " filed " + filing.filed);
    link.href = filing.source_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    evidence.append(link,
      identityEl("p", "Accession " + filing.accession + " · period ended " + (filing.period_end || "not reported")),
      identityEl("p", filing.scope || "Filing facts are a partial extract, not the complete registration record."));
  } else {
    const link = identityEl("a", "Open SEC submissions for CIK " + issuer.cik);
    link.href = "https://www.sec.gov/edgar/browse/?CIK=" + encodeURIComponent(issuer.cik);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    evidence.append(identityEl("p", "No indexed quarterly filing is available in this snapshot."), link);
  }
  host.append(comparison, issuerCard, evidence,
    identityEl("p", "A GLEIF LEI belongs to a legal entity. A listed issuer or filing registrant can be a parent or subsidiary. Confirm only when the filing or official registration evidence supports this exact entity relationship.", "val-note"));

  const reviewer = document.getElementById("identity-reviewer");
  const note = document.getElementById("identity-note");
  const attestation = document.getElementById("identity-attest");
  reviewer.value = existing?.reviewer || "";
  note.value = existing?.note || "";
  attestation.checked = false;
  if (existing) {
    const saved = identityEl("p", "Previously recorded locally: " + existing.decision + " · " + existing.reviewed_at, "identity-saved");
    host.append(saved);
  }
  const canDecide = () => !!reviewer.value.trim() && note.value.trim().length >= 20 && attestation.checked;
  const update = () => {
    const allowed = canDecide();
    document.getElementById("identity-confirm").disabled = !allowed || existing?.decision === "confirmed";
    document.getElementById("identity-reject").disabled = !allowed || existing?.decision === "confirmed";
  };
  reviewer.oninput = update;
  note.oninput = update;
  attestation.onchange = update;
  update();
}

function renderIdentityReview() {
  const candidateSelect = document.getElementById("identity-candidate");
  const issuerSelect = document.getElementById("identity-issuer");
  const status = document.getElementById("identity-status");
  if (!candidateSelect || candidateSelect.dataset.ready) return;
  candidateSelect.dataset.ready = "true";
  mountListingAudit(candidateSelect.closest(".identity-review"));
  if (report.sec_issuers) mountEntityCrosswalk($("listing-audit"));
  populateIdentityIssuerSelect();
  document.getElementById("identity-import").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 512000) throw Error("Candidate file exceeds the 512 KB response cap.");
      gleifReviewSnapshot = validateIdentitySnapshot(JSON.parse(await file.text()));
      candidateSelect.replaceChildren(new Option("Select a GLEIF candidate", ""));
      for (const candidate of gleifReviewSnapshot.candidates)
        candidateSelect.append(new Option(candidate.legal_name + " · " + candidate.lei, candidate.candidate_id));
      candidateSelect.disabled = gleifReviewSnapshot.candidates.length === 0;
      document.getElementById("identity-export").disabled = !identityReviewRecords().some((r) => r.decision === "confirmed");
      status.textContent = gleifReviewSnapshot.candidates.length + " candidates loaded from " + gleifReviewSnapshot.query + ". Retrieved " + gleifReviewSnapshot.retrieved_at + ". Snapshot stays in this tab.";
      appendIdentityEvidence(null, null);
    } catch (error) {
      gleifReviewSnapshot = null;
      candidateSelect.replaceChildren(new Option("Import candidates first", ""));
      candidateSelect.disabled = true;
      status.textContent = error.message || "Could not read candidate file.";
    }
  });
  candidateSelect.addEventListener("change", () => appendIdentityEvidence(selectedIdentityCandidate(), selectedIdentityIssuer()));
  issuerSelect.addEventListener("change", () => appendIdentityEvidence(selectedIdentityCandidate(), selectedIdentityIssuer()));
  for (const [id, decision] of [["identity-confirm", "confirmed"], ["identity-reject", "rejected"]]) {
    document.getElementById(id).addEventListener("click", () => {
      const candidate = selectedIdentityCandidate(), issuer = selectedIdentityIssuer();
      const reviewer = document.getElementById("identity-reviewer").value.trim();
      const note = document.getElementById("identity-note").value.trim();
      if (!candidate || !issuer || !reviewer || note.length < 20 || !document.getElementById("identity-attest").checked) return;
      const records = identityReviewRecords().filter((item) => item.candidate_id !== candidate.candidate_id);
      records.push({candidate_id:candidate.candidate_id, lei:candidate.lei, cik:issuer.cik,
        ticker:issuer.ticker, issuer_name:issuer.name, reviewer, note, decision,
        reviewed_at:new Date().toISOString(), source_snapshot:gleifReviewSnapshot.retrieved_at});
      try {
        saveIdentityReviewRecords(records);
        status.textContent = decision === "confirmed"
          ? "Confirmation recorded in this browser. Export the ledger and apply it to the private issuer master with the command below."
          : "Rejection recorded in this browser; it did not change the issuer master.";
        appendIdentityEvidence(candidate, issuer);
        document.getElementById("identity-export").disabled = !records.some((r) => r.decision === "confirmed");
      } catch {
        status.textContent = "Browser storage is unavailable or full. Export or clear saved review records before continuing.";
      }
    });
  }
  document.getElementById("identity-export").addEventListener("click", () => {
    const decisions = identityReviewRecords().filter((item) => item.decision === "confirmed");
    if (!decisions.length) return;
    const blob = new Blob([JSON.stringify({format:"yelsky-gleif-review-v1", exported_at:new Date().toISOString(), decisions}, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = "yelsky-gleif-review-ledger.json"; link.click(); URL.revokeObjectURL(url);
    status.textContent = decisions.length + " confirmed review(s) exported. Apply them to the private database using the displayed CLI command.";
  });
  document.getElementById("identity-clear").addEventListener("click", () => {
    gleifReviewSnapshot = null;
    candidateSelect.replaceChildren(new Option("Import candidates first", "")); candidateSelect.disabled = true;
    document.getElementById("identity-evidence").replaceChildren(); document.getElementById("identity-decision").hidden = true;
    document.getElementById("identity-export").disabled = !identityReviewRecords().some((r) => r.decision === "confirmed");
    status.textContent = "Imported candidate queue cleared from this tab. Your recorded review ledger remains in this browser.";
  });
}

// Rebuild flags from the visible prefix. Export-wide summaries can include future issuers.
function listingPrefix(audit, day) {
  const requireField = ok => { if (!ok) throw Error("Invalid symbol audit. Check dates, snapshots and venue keys."); };
  function utc(s) {
    requireField(typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{6})?Z$/.test(s)
      && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,19) === s.slice(0,19));
    return s.length === 20 ? s.slice(0,-1)+".000000Z" : s;
  }
  const text = v => typeof v === "string" && !!v.trim() && v.length <= 256;
  const end = utc(day+"T23:59:59.999999Z"), cutoff = utc(audit.as_of);
  const f = audit.filters, seen = new Set(), snapshots = [];
  requireField(audit.instrument_resolution === "unresolved" && text(f?.ticker)
    && (f.exchange === null || text(f.exchange)) && Array.isArray(audit.slots)
    && audit.slot_count === audit.slots.length && Number.isInteger(audit.snapshot_count)
    && audit.snapshot_count > 0 && audit.slot_count * audit.snapshot_count <= 5000);
  const rows = [], flags = [];
  for (const slot of audit.slots) {
    const key = JSON.stringify([slot.ticker, slot.exchange]);
    requireField(text(slot.ticker) && slot.ticker.toUpperCase() === f.ticker && text(slot.exchange)
      && (!f.exchange || slot.exchange.toUpperCase() === f.exchange) && !seen.has(key)
      && Array.isArray(slot.timeline) && slot.timeline.length === audit.snapshot_count);
    seen.add(key);
    const ids = new Set(), ciks = new Set(), names = new Set(), visible = [];
    let last = "", gap = false, returned = false, unknown = false;
    for (const [i, item] of slot.timeline.entries()) {
      const at = utc(item.observed_at), id = item.snapshot_id, obs = item.observation;
      requireField(at >= last && at <= cutoff && text(id) && !ids.has(id));
      last = at;
      ids.add(id);
      const signature = JSON.stringify([at,id,item.source_hashes?.nasdaq,item.source_hashes?.other,item.sec_snapshot_id]);
      if (seen.size === 1) snapshots.push(signature);
      else requireField(signature === snapshots[i]);
      requireField(obs === null ? item.status === "not_observed" :
        item.status === "present" && obs.snapshot_id === id && obs.ticker === slot.ticker
        && obs.exchange === slot.exchange && text(obs.security_name) && (obs.cik === null || obs.cik === "" || (text(obs.cik) && /^\d{1,10}$/.test(obs.cik)))
        && text(obs.source_file));
      if (at > end) continue;
      if (obs) {
        names.add(obs.security_name);
        if (obs.cik) ciks.add(obs.cik);
        else unknown = true;
        returned ||= gap;
      } else if (names.size) gap = true;
      visible.push([item.observed_at,slot.ticker,slot.exchange,obs ? "Observed" : "Gap",
        obs?.security_name || "—",obs?.cik || "—",id,obs?.source_file || "—"]);
    }
    if (!names.size) continue;
    rows.push(...visible);
    const reasons = [ciks.size>1 && "conflicting CIKs", names.size>1 && "name changed",
      returned && "reappeared", unknown && "missing CIK", visible.at(-1)[3]==="Gap" && "latest gap"].filter(Boolean);
    if (reasons.length) flags.push(slot.exchange+" · "+reasons.join(", "));
  }
  return {rows, flags, through:cutoff < end ? audit.as_of : day+" UTC"};
}

// Display an existing snapshot without assigning an instrument ID or inferring
// listing continuity. A CIK may have several securities or trading venues.
function siteDirectory(rows,term) {
  const key=term.trim().toUpperCase();
  const cik=v=>/^\d{1,10}$/.test(v)&&Number(v)>0?String(v).padStart(10,"0"):null;
  if(!key) return [];
  const id=cik(key);
  return rows.filter(r=>r.ticker?.toUpperCase()===key || (id && cik(r.cik)===id) ||
    (key.length>=3 && !id && r.name?.toUpperCase().includes(key)))
    .map(r=>({ticker:r.ticker,exchange:r.exchange,name:r.name,cik:cik(r.cik),sic:r.sic}))
    .sort((a,b)=>Number(b.ticker===key)-Number(a.ticker===key)||
      String(a.ticker).localeCompare(String(b.ticker))||String(a.exchange).localeCompare(String(b.exchange)));
}

function mountSiteDirectory(panel) {
  const input=identityEl("input"), controls=identityEl("div",null,"monitor-controls");
  input.type="search";input.maxLength=100;
  input.placeholder="Ticker, CIK or company name";
  input.setAttribute("aria-label","Find published listings");
  const output=identityEl("div",null,"table-wrap"), note=identityEl("p",null,"val-note");
  note.setAttribute("role","status");
  let offset=0;
  const prev=tb("Previous listings",()=>{offset-=15;draw();});
  const next=tb("More listings",()=>{offset+=15;draw();});
  function draw(){
    output.replaceChildren();
    const matches=siteDirectory(report.rows,input.value);
    prev.disabled=offset===0;next.disabled=offset+15>=matches.length;
    const label=input.value.trim()?matches.length+" listings · "+new Set(matches.map(r=>r.cik).filter(Boolean)).size+" identified CIKs":
      "Exact ticker or CIK, or at least three letters of a company name";
    note.textContent=label+" · SEC snapshot "+report.as_of+" · current snapshot only. Multiple securities can share a CIK.";
    if(!matches.length) return;
    output.append(terminalTable(["Symbol","Venue","SEC registrant","CIK","SIC","Related listings"],
      matches.slice(offset,offset+15).map(r=>{
        const link=identityEl("a",r.cik+" ↗");
        if(r.cik){
          link.href="https://www.sec.gov/edgar/browse/?CIK="+r.cik;
          link.target="_blank";link.rel="noopener noreferrer";
        }
        return [r.ticker||"—",r.exchange||"—",r.name||"—",r.cik?link:"Unresolved",r.sic||"—",
          r.cik?tb("Show CIK "+r.cik,()=>{input.value=r.cik;offset=0;draw();input.focus();}):"—"];
      })));
  }
  input.oninput=()=>{offset=0;draw();};
  controls.append(input,prev,next);
  panel.append(identityEl("h2","Published listings"),controls,note,output);
  draw();
}

function mountListingAudit(anchor) {
  const panel = identityEl("section",null,"health-section");
  panel.id = "listing-audit";
  const controls = identityEl("div",null,"monitor-controls");
  const file = identityEl("input"), day = identityEl("input");
  file.type = "file";
  file.accept = ".json";
  day.type = "date";
  day.max = day.value = report.as_of;
  const status = identityEl("p"), output = identityEl("div",null,"table-wrap");
  status.setAttribute("role","status");
  for (const [name,input] of [["Symbol audit JSON ",file],["Through UTC ",day]]) {
    const label = identityEl("label",name);
    label.append(input);
    controls.append(label);
  }
  let audit = null, version = 0, offset = 0;
  const previous = tb("Previous",()=>{ offset-=20; draw(); });
  const next = tb("Next",()=>{ offset+=20; draw(); });
  function draw() {
    output.replaceChildren();
    previous.disabled = next.disabled = true;
    status.textContent = "";
    if (!audit) return;
    if (!day.value || !day.validity.valid) {
      status.textContent = "Choose a day through "+report.as_of+".";
      return;
    }
    try {
      const {rows,flags,through} = listingPrefix(audit,day.value);
      status.textContent = [through, rows.length ? (offset+1)+"–"+Math.min(offset+20,rows.length)+" of "+rows.length :
        "No observed venue by this cutoff", ...flags].join("  ·  ");
      if (!rows.length) return;
      previous.disabled = offset === 0;
      next.disabled = offset+20 >= rows.length;
      const table = identityEl("table"), head = table.createTHead().insertRow(), body = table.createTBody();
      for (const label of ["Observed UTC","Ticker","Venue","Status","Security","CIK","Snapshot","Source"])
        head.append(identityEl("th",label));
      for (const values of rows.slice(offset,offset+20)) {
        const tr = body.insertRow();
        for (const value of values) tr.insertCell().textContent = value;
      }
      output.append(table);
    } catch {
      audit = null;
      status.textContent = "Invalid symbol audit. Check cutoff, venue keys and snapshot consistency (5,000 observations maximum).";
    }
  }
  function clear() {
    version++;
    audit = null;
    offset = 0;
    file.value = "";
    draw();
  }
  controls.append(previous,next,tb("Clear audit",clear));
  day.oninput = () => { offset=0; draw(); };
  file.onchange = async () => {
    const input = file.files[0];
    clear();
    const request = version;
    if (!input) return;
    try {
      if (input.size > 4194304) throw Error();
      const parsed = JSON.parse(await input.text());
      if (version !== request) return;
      if (!parsed) throw Error();
      audit = parsed;
      draw();
    } catch {
      if (version === request) status.textContent = "Choose a valid symbol audit JSON file up to 4 MiB.";
    }
  };
  mountSiteDirectory(panel);
  const history=identityEl("details");
  history.append(identityEl("summary","Optional listing history audit"),identityEl("p",
    "Open a local yelsky-listing-history --audit-symbol export. Gaps do not establish delisting. Identity remains unresolved. Data stays in this tab.","val-note"),
    controls,status,output);
  panel.append(history);
  anchor.before(panel);
}

// Current SEC associations only. The CIK identifies a filer. Venue and ticker
// are observations, never permanent instrument IDs or proof of class identity.
function entityCrosswalk(snapshot, filters = {}) {
  const {as_of:asOf, snapshot_id:snapshotId, rows} = snapshot;
  if (!Number.isInteger(snapshot.sec_issuers) || snapshot.sec_issuers < 1 || !Array.isArray(rows) ||
      typeof snapshotId !== "string" || !/^[a-f0-9]{64}$/.test(snapshotId) ||
      typeof asOf !== "string" || !/^\d{4}-\d\d-\d\d$/.test(asOf) ||
      !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString().slice(0,10) !== asOf)
    throw Error("A dated SEC listing snapshot is required.");
  const {mode="all", field="any", identifier="", sic="", venue=""} = filters;
  if (!["all","multiple","review","missing"].includes(mode) || !["any","cik","ticker","name"].includes(field) ||
      typeof identifier !== "string" || identifier.length > 100 ||
      typeof sic !== "string" || (sic && !/^\d{2,4}$/.test(sic)) ||
      typeof venue !== "string" || (venue && !/^[A-Z]{1,10}$/.test(venue)))
    throw Error("Use a published venue and a two to four digit SIC prefix.");
  const term = identifier.trim().toUpperCase();
  const id = ["any","cik"].includes(field) && /^\d+$/.test(term) ? term.padStart(10, "0") : null;
  if (term && field === "cik" && !id) throw Error("Use a numeric CIK.");
  if (term && field === "name" && term.length < 3) throw Error("Use at least three characters of the registrant name.");
  if (id && (id.length !== 10 || !Number(id))) throw Error("Use a positive CIK of up to ten digits.");
  const groups = new Map(), symbols = new Map(), names = new Map();
  const clean = value => typeof value === "string" ? value.trim() : "";
  function associate(index, key, cik) {
    if (!key) return;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(cik);
  }
  let excluded = 0;
  for (const row of rows) {
    const cik = row?.cik, ticker = row?.ticker, exchange = row?.exchange;
    if (typeof cik !== "string" || !/^\d{10}$/.test(cik) || !Number(cik) ||
        typeof ticker !== "string" || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker) ||
        typeof exchange !== "string" || !/^[A-Z]{1,10}$/.test(exchange)) {
      excluded++;
      continue;
    }
    const name = clean(row.name), code = clean(row.sic);
    const listing = {ticker, venue:exchange, name, sic:/^\d{4}$/.test(code) ? code : null};
    if (!groups.has(cik)) groups.set(cik, []);
    groups.get(cik).push(listing);
    associate(symbols, ticker, cik);
    associate(names, name.toUpperCase(), cik);
  }
  const issuers = [];
  let selected = 0, related = 0;
  for (const [cik, listings] of groups) {
    const unique = new Set(listings.map(l => l.ticker + ":" + l.venue));
    const flags = [];
    if (unique.size !== listings.length) flags.push("Repeated venue and ticker");
    if (listings.some(l => symbols.get(l.ticker).size > 1)) flags.push("Ticker shared across CIKs");
    if (listings.some(l => names.get(l.name.toUpperCase())?.size > 1)) flags.push("Name shared across CIKs");
    if (new Set(listings.map(l => l.name.toUpperCase()).filter(Boolean)).size > 1) flags.push("Names differ");
    if (new Set(listings.map(l => l.sic).filter(Boolean)).size > 1) flags.push("SICs differ");
    if (listings.some(l => !l.name)) flags.push("Name unavailable");
    if (mode === "multiple" && unique.size < 2 || mode === "review" && !flags.length) continue;
    for (const listing of listings) {
      const match = !term || (id ? cik === id :
        (field !== "name" && listing.ticker === term) ||
        (field !== "ticker" && term.length >= 3 && listing.name.toUpperCase().includes(term)));
      listing.matched = match && (!venue || listing.venue === venue) &&
        (!sic || Boolean(listing.sic?.startsWith(sic))) && (mode !== "missing" || !listing.sic);
    }
    const count = listings.filter(l => l.matched).length;
    if (!count) continue;
    selected += count;
    related += listings.length - count;
    listings.sort((a,b) => Number(b.matched)-Number(a.matched) || a.ticker.localeCompare(b.ticker) ||
      a.venue.localeCompare(b.venue));
    issuers.push({cik, source:"https://www.sec.gov/edgar/browse/?CIK=" + cik,
      distinctListings:unique.size, flags, listings});
  }
  issuers.sort((a,b) => b.distinctListings-a.distinctListings || a.cik.localeCompare(b.cik));
  return {version:1, asOf, snapshotId, source:"SEC ticker associations and issuer submissions",
    scope:"Current snapshot only. Additional rows share a CIK with a match. No security ID or continuity inferred.",
    availableIssuers:groups.size, excluded, selected, related, issuers};
}

function mountEntityCrosswalk(anchor) {
  const panel = identityEl("section",null,"health-section"), controls = identityEl("div",null,"monitor-controls");
  panel.id = "entity-crosswalk";
  const term = identityEl("input"), sic = identityEl("input"), venue = identityEl("select"), mode = identityEl("select");
  const matchField = identityEl("select");
  for (const [value,label] of [["any","Any field"],["ticker","Exact ticker"],["cik","Exact CIK"],["name","Name contains"]])
    matchField.add(new Option(label,value));
  term.type = "search";
  term.placeholder = "CIK, ticker or name";
  term.autocomplete = "off";
  sic.placeholder = "2–4 digits";
  sic.size = 9;
  sic.inputMode = "numeric";
  venue.add(new Option("All venues",""));
  for (const key of [...new Set(report.rows.map(r => r?.exchange))].sort())
    if (typeof key === "string" && /^[A-Z]{1,10}$/.test(key)) venue.add(new Option(key,key));
  for (const [value,label] of [["all","All issuers"],["multiple","Multiple listings"],
      ["review","Review conflicts"],["missing","Missing SIC"]]) mode.add(new Option(label,value));
  for (const [text,field] of [["Issuer group",mode],["Match by",matchField],["Crosswalk search",term],["Venue code",venue],["SIC prefix",sic]]) {
    const label = identityEl("label",text+" ");
    field.setAttribute("aria-label",text);
    label.append(field);
    controls.append(label);
  }
  const status = identityEl("p",null,"val-note"), results = identityEl("div");
  status.setAttribute("role","status");
  const step = 8;
  let data, offset;
  const previous = tb("Previous groups", () => {offset -= step; draw();});
  const next = tb("Next groups", () => {offset += step; draw();});
  const download = tb("Export crosswalk JSON", () => {
    if (data?.issuers.length) saveDownload(JSON.stringify(data),
      "sec-crosswalk-" + data.asOf + ".json", "application/json");
  });
  function draw() {
    results.replaceChildren();
    const list = data.issuers.slice(offset,offset+step);
    previous.disabled = !offset;
    next.disabled = offset+step >= data.issuers.length;
    download.disabled = !list.length;
    status.textContent = data.asOf + " · " + data.issuers.length + " of " + data.availableIssuers +
      " CIKs · " + data.selected + " matched rows · " + data.related + " other rows under those CIKs · " +
      data.excluded + " invalid identities skipped" + (list.length ?
        " · Groups " + (offset+1) + "–" + (offset+list.length) + " by listing count" : " · No matching issuers");
    if (!list.length) return;
    const rows = [];
    for (const issuer of list) {
      for (const listing of issuer.listings) {
        const link = identityEl("a",issuer.cik+" ↗");
        link.href = issuer.source;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        rows.push([link, listing.name || "Unavailable", listing.ticker, listing.venue,
          listing.sic || "Unavailable", issuer.distinctListings, listing.matched ? "Match" : "Same CIK",
          issuer.flags.join(" · ") || "—"]);
      }
    }
    const table = terminalTable(["SEC issuer","Registrant","Ticker","Venue","SIC","Listings","Filter","Review"],rows);
    table.style.maxHeight = "420px";
    table.style.overflow = "auto";
    results.append(table);
  }
  function update() {
    offset = 0;
    data = null;
    try {
      data = entityCrosswalk(report,{mode:mode.value, field:matchField.value, identifier:term.value, venue:venue.value, sic:sic.value.trim()});
    } catch (e) {
      results.replaceChildren();
      previous.disabled = next.disabled = download.disabled = true;
      status.textContent = e.message;
      return;
    }
    draw();
  }
  controls.oninput = update;
  controls.append(tb("Reset crosswalk", () => {
    mode.value = "all";
    matchField.value = "any";
    term.value = venue.value = sic.value = "";
    update();
  }), previous, next, download);
  panel.append(identityEl("h2","SEC issuer and listing crosswalk"), controls,
    identityEl("p","Current SEC associations · exact CIK or ticker, or name contains three or more characters. " +
      "Venue and SIC apply to the same row. A match keeps all listings under its CIK. " +
      "Export includes every matching group and the snapshot ID. No instrument type or listing history inferred.","val-note"),
    status, results);
  anchor.after(panel);
  update();
}
