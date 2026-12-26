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
  if (report.sec_issuers) {
    mountEntityCrosswalk($("listing-audit"));
    mountListingComparison($("entity-crosswalk"));
    mountNyseIssuerEvents($("listing-comparison"));
  }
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

// Companyfacts can supply a number or a zero-padded string. Reject coercions
// from unrelated JSON values, including arrays and booleans.
function identityCik(value) {
  if (typeof value !== "string" && !Number.isSafeInteger(value)) return null;
  return /^\d{1,10}$/.test(value) && Number(value)>0 ? String(value).padStart(10,"0") : null;
}

// Rebuild flags from the visible prefix. Export-wide summaries can include future issuers.
function listingPrefix(audit, day) {
  const requireField = ok => { if (!ok) throw Error("Invalid symbol audit. Check dates, snapshots and venue keys."); };
  function utc(s) {
    requireField(typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{6})?Z$/.test(s)
      && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,19) === s.slice(0,19));
    return s.length === 20 ? s.slice(0,-1)+".000000Z" : s;
  }
  const text = v => typeof v === "string" && !!v.trim() && v.length <= 256 && !/[\x00-\x1f]/.test(v);
  requireField(listingDay(day));
  const end = utc(day+"T23:59:59.999999Z"), cutoff = utc(audit.as_of);
  const f = audit.filters, seen = new Set(), snapshots = [];
  requireField(audit.instrument_resolution === "unresolved" && text(f?.ticker)
    && (f.exchange === null || text(f.exchange)) && Array.isArray(audit.slots)
    && audit.slot_count === audit.slots.length && Number.isInteger(audit.snapshot_count)
    && audit.snapshot_count > 0 && audit.snapshot_count <= 5000 && audit.slot_count * audit.snapshot_count <= 5000);
  const observations = [], intervals = [], flags = [];
  for (const slot of audit.slots) {
    const key = JSON.stringify([slot.ticker, slot.exchange]);
    requireField(text(slot.ticker) && slot.ticker.toUpperCase() === f.ticker && text(slot.exchange)
      && (!f.exchange || slot.exchange.toUpperCase() === f.exchange) && !seen.has(key)
      && Array.isArray(slot.timeline) && slot.timeline.length === audit.snapshot_count);
    seen.add(key);
    const ids = new Set(), ciks = new Set(), names = new Set(), visible = [];
    let last = "", gap = false, returned = false, unknown = false, lastCik = null, lastName = null;
    for (const [i, item] of slot.timeline.entries()) {
      const at = utc(item.observed_at), id = item.snapshot_id, obs = item.observation;
      requireField(at > last && at <= cutoff && text(id) && !ids.has(id));
      last = at;
      ids.add(id);
      const hashes = item.source_hashes, sec = item.sec_snapshot_id;
      requireField((hashes == null || [hashes.nasdaq,hashes.other].every(s=>s==="" || text(s))) &&
        (sec == null || sec === "" || text(sec)));
      const signature = JSON.stringify([at,id,hashes?.nasdaq,hashes?.other,sec]);
      if (seen.size === 1) snapshots.push(signature);
      else requireField(signature === snapshots[i]);
      const cik = identityCik(obs?.cik);
      requireField(obs === null ? item.status === "not_observed" :
        obs && item.status === "present" && obs.snapshot_id === id && obs.ticker === slot.ticker
        && obs.exchange === slot.exchange && text(obs.security_name) && (obs.cik === null || obs.cik === "" || cik)
        && text(obs.source_file));
      if (at > end) continue;
      const review = [];
      if (obs) {
        names.add(obs.security_name);
        if (cik) ciks.add(cik);
        else {unknown = true; review.push("Missing CIK");}
        if (gap) {returned = true; review.push("Reappeared");}
        if (lastCik && cik && lastCik !== cik) review.push("CIK changed · possible ticker reuse");
        if (lastName && lastName !== obs.security_name) review.push("Name changed");
        if (cik) lastCik = cik;
        lastName = obs.security_name;
        gap = false;
      } else if (names.size) {
        gap = true;
        review.push("Not observed");
      }
      visible.push({observedAt:at, ticker:slot.ticker, venue:slot.exchange, status:item.status,
        name:obs?.security_name ?? null, cik, snapshotId:id, sourceFile:obs?.source_file ?? null,
        sourceHashes:hashes ? {nasdaq:hashes.nasdaq,other:hashes.other} : null,
        secSnapshotId:sec || null, review});
    }
    if (!names.size) continue;
    // These bounds are first and last sightings in consecutive snapshots.
    // A gap or unknown CIK cannot establish an interval of issuer identity.
    let run;
    for (const row of visible) {
      observations.push(row);
      if (row.status !== "present") {run = null; continue;}
      if (!run || !row.cik || run.cik !== row.cik || run.name !== row.name) {
        run = {ticker:row.ticker, venue:row.venue, cik:row.cik, name:row.name,
          firstObserved:row.observedAt, firstSnapshot:row.snapshotId, count:0, review:row.review};
        intervals.push(run);
      }
      run.lastObserved = row.observedAt;
      run.lastSnapshot = row.snapshotId;
      run.count++;
    }
    const reasons = [ciks.size>1 && "conflicting CIKs", names.size>1 && "name changed",
      returned && "reappeared", unknown && "missing CIK", gap && "latest gap"].filter(Boolean);
    if (reasons.length) flags.push(slot.exchange+" · "+reasons.join(", "));
  }
  const order = field => (a,b)=>a[field].localeCompare(b[field]) ||
    a.venue.localeCompare(b.venue) || a.ticker.localeCompare(b.ticker);
  observations.sort(order("observedAt"));
  intervals.sort(order("firstObserved"));
  const rows = observations.map(r=>[r.observedAt,r.ticker,r.venue,r.status==="present"?"Observed":"Gap",
    r.name || "—",r.cik || "—",r.review.join(" · ") || "—",r.sourceFile || "—",r.snapshotId]);
  return {rows, flags, observations, intervals, through:cutoff < end ? audit.as_of : day+" UTC"};
}

// Display an existing snapshot without assigning an instrument ID or inferring
// listing continuity. A CIK may have several securities or trading venues.
function siteDirectory(rows,term) {
  const key=term.trim().toUpperCase();
  if(!key) return [];
  const id=identityCik(key);
  return rows.filter(r=>typeof r?.ticker==="string" && (r.ticker.toUpperCase()===key ||
    (id && identityCik(r.cik)===id) ||
    (key.length>=3 && !id && typeof r.name==="string" && r.name.toUpperCase().includes(key))))
    .map(r=>({ticker:r.ticker,exchange:r.exchange,name:r.name,cik:identityCik(r.cik),sic:r.sic}))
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
  const file = identityEl("input"), day = identityEl("input"), mode = identityEl("select");
  file.type = "file";
  file.accept = ".json";
  day.type = "date";
  day.max = day.value = report.as_of;
  mode.add(new Option("Individual observations","rows"));
  mode.add(new Option("Consecutive sightings","intervals"));
  const status = identityEl("p"), output = identityEl("div",null,"table-wrap");
  status.setAttribute("role","status");
  for (const [name,input] of [["Symbol audit JSON ",file],["Through UTC ",day],["Timeline view ",mode]]) {
    const label = identityEl("label",name);
    input.setAttribute("aria-label",name.trim());
    label.append(input);
    controls.append(label);
  }
  let audit = null, view = null, version = 0, offset = 0;
  const previous = tb("Previous",()=>{ offset-=20; draw(); });
  const next = tb("Next",()=>{ offset+=20; draw(); });
  const download = tb("Export timeline JSON",()=>{
    if (!view?.observations.length) return;
    const {through,flags,observations,intervals} = view;
    saveDownload(JSON.stringify({version:1,through,flags,observations,intervals,
      instrumentResolution:"unresolved",scope:"Consecutive observations only. No effective dates or delisting inferred."}),
      "listing-observations-"+day.value+".json","application/json");
  });
  function draw() {
    output.replaceChildren();
    previous.disabled = next.disabled = download.disabled = true;
    status.textContent = "";
    if (!audit) return;
    if (!day.value || !day.validity.valid) {
      status.textContent = "Choose a day through "+report.as_of+".";
      return;
    }
    try {
      view ??= listingPrefix(audit,day.value);
      const {flags,through} = view;
      const grouped = mode.value==="intervals", rows = grouped ? view.intervals : view.rows;
      status.textContent = [through, rows.length ? (offset+1)+"–"+Math.min(offset+20,rows.length)+" of "+rows.length :
        "No observed venue by this cutoff", ...flags].join("  ·  ");
      if (!rows.length) return;
      download.disabled = false;
      previous.disabled = offset === 0;
      next.disabled = offset+20 >= rows.length;
      const page = rows.slice(offset,offset+20);
      output.append(grouped ? terminalTable(
        ["First seen UTC","Last seen UTC","Ticker","Venue","CIK","Security","Observations","Review"],
        page.map(r=>[r.firstObserved,r.lastObserved,r.ticker,r.venue,r.cik,r.name,r.count,r.review.join(" · ") || "—"])) :
        terminalTable(["Observed UTC","Ticker","Venue","Status","Security","CIK","Review","Source","Snapshot"],page));
    } catch {
      audit = view = null;
      file.value = "";
      previous.disabled = next.disabled = download.disabled = true;
      status.textContent = "Invalid symbol audit. Check cutoff, venue keys and snapshot consistency (5,000 observations maximum).";
    }
  }
  function clear(keepFile=false) {
    version++;
    audit = view = null;
    offset = 0;
    if (!keepFile) file.value = "";
    draw();
  }
  controls.append(previous,next,download,tb("Clear audit",()=>clear()));
  day.oninput = () => { offset=0; view=null; draw(); };
  mode.onchange = () => { offset=0; draw(); };
  file.onchange = async () => {
    const input = file.files[0];
    clear(true);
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
      if (version !== request) return;
      clear();
      status.textContent = "Choose a valid symbol audit JSON file up to 4 MiB.";
    }
  };
  mountSiteDirectory(panel);
  const history=identityEl("details");
  history.append(identityEl("summary","Optional listing history audit"),identityEl("p",
    "Open a local yelsky-listing-history --audit-symbol export. Consecutive sightings group a venue, ticker, CIK and name until a change or gap. Gaps do not establish delisting. The download contains both views through the chosen cutoff. Data stays in this tab.","val-note"),
    controls,status,output);
  panel.append(history);
  anchor.before(panel);
}

// Current SEC associations only. The CIK identifies a filer. Venue and ticker
// are observations, never permanent instrument IDs or proof of class identity.
function listingDay(day) {
  return typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
}

function entityCrosswalk(snapshot, filters = {}) {
  const {as_of:asOf, snapshot_id:snapshotId, rows} = snapshot;
  if (!Number.isInteger(snapshot.sec_issuers) || snapshot.sec_issuers < 1 || !Array.isArray(rows) ||
      typeof snapshotId !== "string" || !/^[a-f0-9]{64}$/.test(snapshotId) ||
      !listingDay(asOf))
    throw Error("A dated SEC listing snapshot is required.");
  const {mode="all", field="any", identifier="", sic="", venue=""} = filters;
  if (!["all","multiple","venues","collisions","review","missing"].includes(mode) || !["any","cik","ticker","name"].includes(field) ||
      typeof identifier !== "string" || identifier.length > 100 ||
      typeof sic !== "string" || (sic && !/^\d{2,4}$/.test(sic)) ||
      typeof venue !== "string" || (venue && !/^[A-Z]{1,10}$/.test(venue)))
    throw Error("Use a published venue and a two to four digit SIC prefix.");
  const term = identifier.trim().toUpperCase();
  const id = ["any","cik"].includes(field) && /^\d+$/.test(term) ? term.padStart(10, "0") : null;
  if (term && field === "cik" && !id) throw Error("Use a numeric CIK.");
  if (term && field === "name" && term.length < 3) throw Error("Use at least three characters of the registrant name.");
  if (id && (id.length !== 10 || !Number(id))) throw Error("Use a positive CIK of up to ten digits.");
  const groups = new Map(), symbols = new Map(), slots = new Map(), names = new Map();
  const clean = value => typeof value === "string" ? value.trim() : "";
  function associate(index, key, cik) {
    if (!key) return;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(cik);
  }
  let excluded = 0;
  for (const row of rows) {
    const cik = identityCik(row?.cik), ticker = row?.ticker, exchange = row?.exchange;
    if (!cik ||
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
    associate(slots, ticker+":"+exchange, cik);
    associate(names, name.toUpperCase(), cik);
  }
  const issuers = [];
  let selected = 0, related = 0, multipleVenues = 0, collisions = 0;
  for (const [cik, listings] of groups) {
    const unique = new Set(listings.map(l => l.ticker + ":" + l.venue));
    const venues = new Set(listings.map(l=>l.venue));
    const shared = [...unique].some(key=>slots.get(key).size>1);
    const repeated = unique.size !== listings.length;
    if (venues.size>1) multipleVenues++;
    if (shared || repeated) collisions++;
    const flags = [];
    if (repeated) flags.push("Repeated venue and ticker");
    if (shared) flags.push("Same venue and ticker under different CIKs");
    if (listings.some(l => symbols.get(l.ticker).size > 1)) flags.push("Ticker shared across CIKs");
    if (listings.some(l => names.get(l.name.toUpperCase())?.size > 1)) flags.push("Name shared across CIKs");
    if (new Set(listings.map(l => l.name.toUpperCase()).filter(Boolean)).size > 1) flags.push("Names differ");
    if (new Set(listings.map(l => l.sic).filter(Boolean)).size > 1) flags.push("SICs differ");
    if (listings.some(l => !l.name)) flags.push("Name unavailable");
    if (mode === "multiple" && unique.size < 2 || mode === "review" && !flags.length ||
        mode === "venues" && venues.size < 2 || mode === "collisions" && !(shared || repeated)) continue;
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
    availableIssuers:groups.size, excluded, selected, related, multipleVenues, collisions,
    complete:!excluded && groups.size === snapshot.sec_issuers && selected === rows.length &&
      (snapshot.row_count == null || rows.length === snapshot.row_count),
    issuers};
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
      ["venues","Multiple venues"],["collisions","Repeated ticker and venue"],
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
      data.excluded + " invalid identities skipped · " + data.multipleVenues +
      " CIKs on multiple venues and " + data.collisions + " with repeated keys across the snapshot" + (list.length ?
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

// Accept only a complete earlier SEC crosswalk. Rebuild exact keys from the
// observations, never from supplied flags, links or a selected page.
function compareListingSnapshots(earlier, later) {
  function index(data) {
    const requireValid=valid=>{
      if (!valid) throw Error("Choose an unfiltered SEC crosswalk with complete, unique listing keys.");
    };
    requireValid(data?.version===1 && data.source==="SEC ticker associations and issuer submissions" &&
      listingDay(data.asOf) && typeof data.snapshotId==="string" && /^[a-f0-9]{64}$/.test(data.snapshotId) &&
      (data.complete===undefined || data.complete===true) && data.excluded===0 && data.related===0 && Array.isArray(data.issuers) &&
      data.issuers.length>0 && data.availableIssuers===data.issuers.length &&
      Number.isSafeInteger(data.selected) && data.selected>=data.issuers.length);
    const listings=new Map(), ids=new Set();
    for (const issuer of data.issuers) {
      const cik=identityCik(issuer?.cik);
      requireValid(cik && !ids.has(cik) && Array.isArray(issuer.listings) && issuer.listings.length &&
        issuer.distinctListings===issuer.listings.length);
      ids.add(cik);
      for (const item of issuer.listings) {
        const {ticker,venue,name,sic}=item || {};
        requireValid(item?.matched===true && typeof ticker==="string" && /^[A-Z][A-Z0-9.-]{0,14}$/.test(ticker) &&
          typeof venue==="string" && /^[A-Z]{1,10}$/.test(venue) && typeof name==="string" &&
          name.length<=256 && !/[\x00-\x1f]/.test(name) && (sic===null || typeof sic==="string" && /^\d{4}$/.test(sic)));
        const key=ticker+":"+venue;
        requireValid(!listings.has(key));
        listings.set(key,{cik,name,sic});
      }
    }
    requireValid(listings.size===data.selected);
    return listings;
  }
  const before=index(earlier), after=index(later);
  if (earlier.asOf>=later.asOf || earlier.snapshotId===later.snapshotId)
    throw Error("Choose a distinct SEC crosswalk dated before "+later.asOf+".");
  const rows=[];
  for (const key of [...new Set([...before.keys(),...after.keys()])].sort()) {
    const [ticker,venue]=key.split(":"), a=before.get(key) || null, b=after.get(key) || null;
    const changes=[];
    if (!a) changes.push("Only later");
    else if (!b) changes.push("Only earlier");
    else if (a.cik!==b.cik) changes.push("CIK changed · possible ticker reuse");
    else {
      if (a.name!==b.name) changes.push("Name changed");
      if (a.sic!==b.sic) changes.push("SIC changed");
    }
    rows.push({ticker,venue,earlier:a,later:b,changes});
  }
  const stamp=({asOf,snapshotId})=>({asOf,snapshotId});
  return {version:1,earlier:stamp(earlier),later:stamp(later),rows,
    scope:"Same ticker and venue in two supplied SEC snapshots. Missing observations leave status unknown. No effective dates, delisting or instrument continuity inferred."};
}

// Multiple SEC publications can share a ticker map and a cutoff day.
// Identify the observed fields, including both sides of a local comparison.
// Nothing from a supplied crosswalk is trusted as a fingerprint or a URL.
async function observedDirectoryDigest(rows) {
  if(!globalThis.crypto?.subtle) return null;
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(rows)));
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("");
}

async function identifyLocalDirectories(result) {
  const compare=(a,b)=>a<b?-1:a>b?1:0;
  for(const side of ["earlier","later"]) {
    const lines=result.rows.filter(row=>row[side]).map(row=>
      [row.ticker,row.venue,row[side].cik,row[side].name,row[side].sic]);
    lines.sort((a,b)=>compare(a[0],b[0]) || compare(a[1],b[1]));
    result[side].fieldsSha256=await observedDirectoryDigest(lines);
  }
  return result;
}

// The pinned SEC directory is a public report projection, not a venue feed.
// Bind both observations before rendering, including all unfiltered later rows.
async function publishedListingComparison(snapshot) {
  const reference=snapshot.directory_reference, target=reference?.comparison;
  const expected="563ad8ee923136f6484399e5b1d8a9f7e398f3373ed97de80cb2d88dea92afbb";
  const check=ok=>{if(!ok) throw Error("The published directories do not reconcile. Reload a complete report.");};
  check(reference?.version===1 && reference.policy==="sec_issuers_v1" &&
    reference.snapshot_id==="29621a7657c7bbc62d00077e7b87adef781ab6e0dd2624d7ffbbe86b25962b7b" &&
    reference.as_of==="2026-12-19" && reference.generated_at_utc==="2026-12-19T18:04:47.897358+00:00" &&
    reference.source_commit==="07119672daf2c5ab6790446a2f717b5438494ffd" &&
    reference.retrieved_at==="2026-12-19T15:07:06.876145+00:00" &&
    reference.build_commit==="f7f214ae54b293cbedc5ee070a38e3bd161b339c" && reference.fields_sha256===expected &&
    target?.snapshot_id===snapshot.snapshot_id && target?.as_of===snapshot.as_of &&
    listingDay(snapshot.as_of) && snapshot.as_of>reference.as_of &&
    Array.isArray(reference.rows) && reference.rows.length===5819 && Array.isArray(snapshot.rows) &&
    target.symbols===snapshot.rows.length && target.issuers===snapshot.sec_issuers &&
    typeof target.fields_sha256==="string" && /^[a-f0-9]{64}$/.test(target.fields_sha256));
  if (!globalThis.crypto?.subtle) throw Error("A secure browser context is needed to verify published directories.");
  // Match the producer's ticker and venue ordering without locale collation.
  const compare=(a,b)=>a<b?-1:a>b?1:0;
  const sides=[reference.rows,snapshot.rows.map(row=>{
    check(["ticker","exchange","cik","name","sic"].every(k=>typeof row?.[k]==="string"));
    return [row.ticker,row.exchange,row.cik,row.name.trim(),row.sic.trim()||null];
  }).sort((a,b)=>compare(a[0],b[0]) || compare(a[1],b[1]))];
  const verified=sides.map((rows,i)=>{
    const selection=rows.map(line=>{
      check(Array.isArray(line) && line.length===5);
      const [ticker,exchange,cik,name,sic]=line;
      check(typeof cik==="string" && identityCik(cik)===cik && typeof name==="string" && name.trim()===name && name &&
        (sic===null || typeof sic==="string" && /^\d{4}$/.test(sic)));
      return {ticker,exchange,cik,name,sic};
    });
    const result=entityCrosswalk({rows:selection,sec_issuers:i?target.issuers:4471,
      row_count:i?(snapshot.row_count??target.symbols):5819,as_of:i?snapshot.as_of:reference.as_of,
      snapshot_id:i?snapshot.snapshot_id:reference.snapshot_id});
    check(result.complete && !result.collisions);
    return result;
  });
  const [earlier,later]=await Promise.all(sides.map(observedDirectoryDigest));
  check(earlier===expected && later===target.fields_sha256);
  const result=compareListingSnapshots(...verified);
  result.earlier.fieldsSha256=earlier;
  result.earlier.reportGeneratedUTC=reference.generated_at_utc;
  result.earlier.sourceCommit=reference.source_commit;
  result.earlier.sourceRetrievedUTC=reference.retrieved_at;
  result.earlier.reportCommit=reference.build_commit;
  result.later.fieldsSha256=later;
  result.source="SEC EDGAR · ticker associations, issuer submissions and eligible dollar facts";
  result.policy="sec_issuers_v1";
  result.method="https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data";
  return result;
}

// Match a filing only by the observed issuer. A new symbol in an 8-K
// cannot replace the ticker in an earlier or a later SEC directory.
function directoryDisclosureIndex(comparison) {
  if(comparison?.policy!=="sec_issuers_v1" || !comparison.source ||
     !listingDay(comparison.later?.asOf) || typeof disclosedLifecycle!=="function") return [];
  const before=comparison.later.asOf;
  return disclosedLifecycle(before,before).filter(item=>{
    const id=item?.cik, a=item?.accession;
    if(typeof id!=="string" || identityCik(id)!==id || !listingDay(item.published) ||
       item.published>=before || typeof a!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(a) ||
       !Number(a.slice(0,10)) || !Number(a.slice(-6)) || typeof item.document!=="string" ||
       !/^[a-zA-Z0-9_-]+\.(?:html?|xml)$/.test(item.document)) return false;
    const dir="https://www.sec.gov/Archives/edgar/data/"+Number(id)+"/";
    // Exchange notices belong to the subject issuer. Only a reviewed
    // notice can bridge a separate filer archive to the issuer directory.
    const exchange=item.form==="25-NSE";
    if(exchange) {
      if(id!=="0001380106" || a!=="0001354457-26-001155" || item.filer_cik!=="0001354457" ||
         item.document!=="primary_doc.xml" || item.published!=="2026-12-09" ||
         item.filed!==null || item.accepted!==null || item.date_source!==dir) return false;
    } else if(item.filer_cik!==id) return false;
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(item.filer_cik)+"/"+a.replaceAll("-","")+"/";
    return item.source===root+item.document && item.index===root+a+"-index.htm" &&
      [item.index,dir,root+a+".txt"].includes(item.date_source);
  });
}

function selectedDirectoryDisclosures(records,selection) {
  const keys=new Map();
  for(const row of selection) for(const side of ["earlier","later"]) {
    const cik=row[side]?.cik;
    if(!cik) continue;
    if(!keys.has(cik)) keys.set(cik,[]);
    keys.get(cik).push({side,ticker:row.ticker,venue:row.venue});
  }
  return records.filter(r=>keys.has(r.cik)).map(r=>({...r,directory_observations:keys.get(r.cik)}));
}

function directoryDisclosurePanel(records,before) {
  const host=identityEl("div");
  host.id="directory-disclosures";
  const items=identityEl("div"), context=identityEl("p",
    "Selected SEC disclosures published before "+before+". Linked by issuer CIK only. "+
    "A disclosed symbol does not change the directory or establish a trading interval.","val-note");
  const disclosure=tb(records.length+" linked SEC observations",()=>{
    items.hidden=!items.hidden;
    disclosure.setAttribute("aria-expanded",String(!items.hidden));
  });
  disclosure.setAttribute("aria-expanded","false");
  disclosure.setAttribute("aria-controls","directory-evidence");
  items.id="directory-evidence";
  items.hidden=true;
  const link=(title,url)=>{
    const anchor=identityEl("a",title);
    anchor.href=url;
    anchor.rel="noopener noreferrer";
    anchor.target="_blank";
    return anchor;
  };
  // A compact disclosure list preserves room for the directory on narrow screens.
  for(const r of records) {
    const item=identityEl("div",null,"val-note");
    const info=identityEl("p",r.issuer+" · "+r.cik+(r.symbol?" · disclosed "+r.symbol:"")+
      " · "+r.kind+" · "+r.status);
    const dates=identityEl("p","Event "+(r.event_date||"unspecified")+" · published "+r.published+
      " · filed "+(r.filed||"unverified")+" · accepted "+(r.accepted?r.accepted+" ET":"unverified"));
    const refs=identityEl("p",r.filer+" · "+r.section+" · ");
    refs.append(link(r.form+" "+r.accession,r.source)," · ",link("Filing index",r.index));
    if(r.date_source!==r.index) refs.append(" · ",link(r.verification,r.date_source));
    item.append(info,identityEl("p",r.description),dates,refs);
    items.append(item);
  }
  host.append(disclosure,context,items);
  return host;
}

function mountListingComparison(anchor) {
  const panel=identityEl("details",null,"health-section"), controls=identityEl("div",null,"monitor-controls");
  panel.id="listing-comparison";
  const file=identityEl("input"), query=identityEl("input"), filter=identityEl("select");
  file.type="file"; file.accept=".json";
  query.type="search"; query.maxLength=100; query.placeholder="Ticker, CIK or name";
  for (const label of ["Changes only","Name changed","SIC changed","CIK changed","Only earlier","Only later","All keys"])
    filter.add(new Option(label,label));
  for (const [text,input] of [["Earlier SEC crosswalk JSON ",file],["Review ",filter],["Search both dates ",query]]) {
    const label=identityEl("label",text);
    input.setAttribute("aria-label",text.trim());
    label.append(input);
    controls.append(label);
  }
  const status=identityEl("p",null,"val-note"), output=identityEl("div");
  status.setAttribute("role","status");
  let revision=0, comparison=null, matches=[], offset=0;
  let records=[], related=[];
  const step=20;
  const provenance=identityEl("p","","val-note");
  const available=Boolean(report.directory_reference);
  file.parentElement.hidden=available;
  function sourceNote() {
    provenance.replaceChildren();
    if (!comparison) return;
    const id=side=>comparison[side].fieldsSha256?.slice(0,12) || "unavailable";
    const editions=" · SHA-256 of fields "+id("earlier")+" → "+id("later");
    if (!comparison.source) {
      provenance.textContent="Local earlier directory · unverified input. This tab only."+editions;
      return;
    }
    const source=identityEl("a","SEC methodology");
    source.href=comparison.method;
    source.target="_blank";
    source.rel="noopener noreferrer";
    provenance.append(comparison.source+" · ",source,
      editions+". Counts describe this report’s covered issuers. A missing key can reflect eligibility or data changes.");
  }
  const previous=tb("Previous keys",()=>{offset-=step;draw();});
  const next=tb("Next keys",()=>{offset+=step;draw();});
  const download=tb("Export comparison JSON",()=>{
    if (!comparison || !matches.length) return;
    const scope=comparison.source ? {issuer_disclosures:related,
      disclosure_scope:"Selected SEC publications before the later cutoff. Joined on issuer CIK. No implied listing interval."} : {};
    saveDownload(JSON.stringify({...comparison,...scope,rows:matches,
      selection:{view:filter.value,query:query.value.trim(),selected:matches.length,available:comparison.rows.length}}),
      "listing-comparison-"+comparison.earlier.asOf+"-"+comparison.later.asOf+".json","application/json");
  });
  function draw(){
    output.replaceChildren();
    previous.disabled=next.disabled=download.disabled=true;
    if (!comparison) return;
    const term=query.value.trim().toUpperCase(), cik=identityCik(term);
    const {earlier,later,rows}=comparison;
    const symbolMatches=new Set(term && !cik?records.filter(r=>r.symbol===term).map(r=>r.cik):[]);
    matches=rows.filter(row=>{
      if (filter.value==="Changes only" && !row.changes.length) return false;
      if (filter.value!=="Changes only" && filter.value!=="All keys" &&
          !row.changes.some(label=>label.startsWith(filter.value))) return false;
      return !term || row.ticker===term || [row.earlier,row.later].some(item=>item &&
        (cik?item.cik===cik:symbolMatches.has(item.cik) || term.length>=3 && item.name.toUpperCase().includes(term)));
    });
    status.textContent=earlier.asOf+" → "+later.asOf+" · "+rows.length+" venue and ticker keys · "+
      (matches.length?(offset+1)+"–"+Math.min(matches.length,offset+step)+" of "+matches.length+" matches":"No matching keys");
    related=selectedDirectoryDisclosures(records,matches);
    if (!matches.length) return;
    previous.disabled=offset===0;
    next.disabled=offset+step>=matches.length;
    download.disabled=false;
    const cells=item=>{
      if(!item) return ["Not observed",null,null];
      const link=identityEl("a",item.cik);
      link.href="https://www.sec.gov/edgar/browse/?CIK="+item.cik;
      link.target="_blank";
      link.rel="noopener noreferrer";
      link.title="View SEC filings for CIK "+item.cik;
      return [link,item.name || "Unavailable",item.sic];
    };
    if(symbolMatches.size && matches.some(r=>r.ticker!==term))
      output.append(identityEl("p","The search includes a symbol from a filing. Directory tickers are shown as published.","val-note"));
    output.append(terminalTable(["Ticker","Venue","Review","Earlier CIK","Earlier name","Earlier SIC",
      "Later CIK","Later name","Later SIC"],matches.slice(offset,offset+step).map(row=>
      [row.ticker,row.venue,row.changes.join(" · ") || "Same fields",...cells(row.earlier),...cells(row.later)])));
    if(related.length) output.append(directoryDisclosurePanel(related,later.asOf));
  }
  function clear(keepFile=false){
    revision++;
    comparison=null; matches=[]; records=[]; related=[]; offset=0;
    if (!keepFile) file.value="";
    query.value=""; filter.selectedIndex=0;
    filter.disabled=query.disabled=true;
    status.textContent="";
    sourceNote();
    draw();
  }
  async function loadPublished(){
    clear();
    file.parentElement.hidden=true;
    const request=revision;
    status.textContent="Checking both SEC directories…";
    try {
      const result=await publishedListingComparison(report);
      if (request!==revision) return;
      records=directoryDisclosureIndex(result);
      comparison=result;
      filter.disabled=query.disabled=false;
      sourceNote();
      draw();
    } catch(error) {
      if (request!==revision) return;
      status.textContent=error.message;
    }
  }
  filter.onchange=query.oninput=()=>{offset=0;draw();};
  file.onchange=async()=>{
    const input=file.files[0];
    clear(true);
    const request=revision;
    if (!input) return;
    try {
      if (input.size>4194304) throw Error("Choose a crosswalk up to 4 MiB.");
      const raw=await input.text();
      if (request!==revision) return;
      const local=await identifyLocalDirectories(compareListingSnapshots(JSON.parse(raw),entityCrosswalk(report)));
      if(request!==revision) return;
      comparison=local;
      sourceNote();
      filter.disabled=query.disabled=false;
      draw();
    } catch(error) {
      if (request!==revision) return;
      clear();
      status.textContent=error instanceof SyntaxError?"Invalid crosswalk JSON.":error.message;
    }
  };
  if (available) {
    controls.prepend(tb("Published comparison",loadPublished),tb("Use local directory",()=>{
      clear();
      file.parentElement.hidden=false;
      file.focus();
    }));
    let firstOpen=true;
    panel.addEventListener("toggle",()=>{
      if (panel.open && firstOpen) {
        firstOpen=false;
        loadPublished();
      }
    });
  }
  controls.append(previous,next,download,tb("Clear comparison",()=>clear()));
  panel.append(identityEl("summary","Compare two SEC listing snapshots"),
    identityEl("p",(available?"Compare the included historical SEC directory with ":"No comparable earlier edition is bundled. An unfiltered earlier crosswalk can be compared with ")+
      report.as_of+". Search either name or CIK."+(available?" Selected disclosed symbols are also searchable.":"")+" An absent row leaves its status unknown. No delisting or instrument identity is inferred.","val-note"),
    controls,status,provenance,output);
  anchor.after(panel);
  clear();
}

// A CIK can survive a legal succession, and a ticker can move to another
// registrant. These local keys identify the parties in the cited events only.
// Never use them for adjusting prices, filling intervals, or promoting a match.
function nyseIssuerEvents({asOf, filedBefore, through, knownThrough,
                           query="", kind="all"}) {
  if (![asOf,filedBefore,through].every(listingDay) || filedBefore>asOf || through>asOf)
    throw Error("Use valid event and filing dates within the report cutoff.");
  if (knownThrough!==undefined && !listingDay(knownThrough))
    throw Error("Set the last day included in the research catalogue.");
  if (!["all","plan","symbol","succession","distribution","merger","notice"].includes(kind))
    throw Error("Choose a supported event type.");
  if (typeof query!=="string" || query.length>40)
    throw Error("Use an exact NYSE symbol or issuer CIK.");
  const search=query.trim().toUpperCase();
  const numeric=/^\d{1,10}$/.test(search) && Number(search)>0;
  if (search && !numeric && !/^[A-Z]{1,5}$/.test(search))
    throw Error("Use an exact NYSE symbol or issuer CIK.");
  const recorded="2026-12-26";
  if (knownThrough!==undefined && recorded>knownThrough) return [];

  const parent="0000004281", alcoa="0001675149", arconic="0001790982", exchange="0000876661";
  // Filer, filing date, accepted (Eastern), accession, primary document,
  // supplementary evidence. Retain dates separately when acceptance is earlier.
  const filings={
    plan16:[parent,"2016-10-05","2016-10-05 17:29:02","0001193125-16-731663","d249430d8k.htm","d249430dex991.htm"],
    parent16:[parent,"2016-11-01","2016-11-01 16:53:02","0001193125-16-755445","d273759d8k.htm","d273759dex991.htm"],
    child16:[alcoa,"2016-11-01","2016-11-01 16:49:03","0001193125-16-755437","d281837d8k.htm","d281837dex991.htm"],
    annual17:[parent,"2018-02-26","2018-02-23 17:34:24","0000004281-18-000042","form10k.htm",null,"10-K"],
    plan20:[parent,"2020-02-06","2020-02-06 16:39:10","0001104659-20-011945","tm206942d1_8k.htm","tm206942d1_ex99-1.htm"],
    child20:[arconic,"2020-04-03","2020-04-03 16:31:58","0001104659-20-043138","tm2014707d1_8k.htm","tm2014707d1_ex99-2.htm"],
    parent20:[parent,"2020-04-06","2020-04-06 17:21:13","0001104659-20-043824","tm2015094d1_8k.htm","tm2015094d1_ex99-3.htm"],
    annual20:[parent,"2021-02-16","2021-02-16 16:44:06","0000004281-21-000049","arnc-20201231.htm",null,"10-K"],
    close:[arconic,"2023-08-18","2023-08-18 09:03:44","0001140361-23-040367","brhc20057664_8k.htm"],
    notice:[exchange,"2023-08-18","2023-08-18 09:35:40","0000876661-23-000671","primary_doc.xml","ruleprovisionnotice.htm","25-NSE"]
  };
  const parties={
    "parent-pa":[parent,"Pennsylvania"],
    "successor-de":[parent,"Delaware"],
    "alcoa-de":[alcoa,"Delaware"],
    "arconic-de":[arconic,"Delaware"]
  };
  const rows=[];
  function add(id,source,event,party,name,symbol,type,title,section,detail,terms={}) {
    const [filer,filed,acceptedET,accession,document,attachment,form="8-K"]=filings[source];
    const [cik,jurisdiction]=parties[party];
    if (filed>=filedBefore || event>through ||
        (kind!=="all" && kind!==type) ||
        (search && (numeric ? cik!==search.padStart(10,"0") : symbol!==search))) return;
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(filer)+"/"+accession.replaceAll("-","")+"/";
    rows.push({id,venue:"NYSE",symbol,party,instrument:party+"-common",cik,name,jurisdiction,
      event,type,title,section,detail,scheduled:null,suspended:null,record:null,basis:null,received:null,held:null,
      cash:null,currency:null,...terms,filer,filed,acceptedET,recorded,accession,form,
      index:root+accession+"-index.htm",primary:root+document,exhibit:attachment?root+attachment:null});
  }
  add("old-aa","plan16","2016-09-29","parent-pa","Alcoa Inc.","AA","plan",
    "Separation announced","Exhibit 99.1",
    "AA identifies the parent. The proposed distribution ratio depends on a reverse split vote. No final ratio applied.",
    {scheduled:"2016-11-01"});
  add("rename","parent16","2016-10-31","parent-pa","Arconic Inc.",null,"symbol",
    "Legal name change","Item 5.03",
    "Alcoa Inc. became Arconic Inc. at 11:59 p.m. The trading symbol change is a separate observation.");
  add("new-aa","child16","2016-11-01","alcoa-de","Alcoa Corporation","AA","distribution",
    "AA reassigned","Exhibit 99.1",
    "Newly independent issuer. Holders received one share for three parent shares and kept their parent shares.",
    {record:"2016-10-20",basis:"Spin-off",received:1,held:3});
  add("arconic-pa","parent16","2016-11-01","parent-pa","Arconic Inc.","ARNC","symbol",
    "Parent starts as ARNC","Exhibit 99.1",
    "Shareholders retained their parent stock. AA now refers to a separate corporation.");
  add("arconic-de","annual17","2017-12-31","successor-de","Arconic Inc.","ARNC","succession",
    "Successor issuer","Background · Arconic Inc. Reincorporation",
    "The Pennsylvania corporation ceased to exist. Each common share converted to one Delaware successor share. ARNC continued without interruption.",
    {basis:"Conversion",received:1,held:1});
  add("plan-arnc","plan20","2020-02-06","successor-de","Arconic Inc.","ARNC","plan",
    "Further separation announced","Exhibit 99.1",
    "The parent plans to use HWM and a new issuer intends to list as ARNC. Completion remains unconfirmed in this announcement.",
    {scheduled:"2020-04-01"});
  add("rename-howmet","parent20","2020-03-31","successor-de","Howmet Aerospace Inc.",null,"symbol",
    "Howmet legal name","Item 5.03",
    "The Delaware certificate changed Arconic Inc. to Howmet Aerospace Inc. at 11:59 p.m. The HWM ticker starts separately.");
  add("new-arnc","child20","2020-04-01","arconic-de","Arconic Corporation","ARNC","distribution",
    "ARNC reassigned","Cover and Exhibit 99.2",
    "Newly independent issuer. Holders received one new common share per four shares of the former Arconic Inc.",
    {record:"2020-03-19",basis:"Spin-off",received:1,held:4});
  add("howmet","parent20","2020-04-01","successor-de","Howmet Aerospace Inc.","HWM","symbol",
    "Parent changes to HWM","Cover and Exhibit 99.3",
    "The continuing issuer is the former Arconic Inc. The ARNC shares distributed to holders have a different issuer.");
  add("annual-confirmation","annual20","2020-04-01","successor-de","Howmet Aerospace Inc.","HWM","symbol",
    "Annual confirmation","Items 1 and 5",
    "The annual report identifies the earlier ARNC listing and distinguishes HWM from the separate ARNC company.");
  add("merger","close","2023-08-18","arconic-de","Arconic Corporation","ARNC","merger",
    "Acquisition closed","Introductory note and Item 3.01",
    "Arconic survived as a subsidiary of Arsenal AIC Parent LLC. Eligible shares converted to cash rights, subject to exclusions. The issuer requested suspension and removal.",
    {cash:30,currency:"USD",basis:"Cash right per eligible share"});
  add("notice","notice","2023-08-18","arconic-de","Arconic Corporation","ARNC","notice",
    "Removal notice","NYSE · Exhibit 99.25",
    "NYSE confirmed suspension on August 18 following the pre-open merger. It planned removal at the August 29 open. Last trading day and legal delisting effective date remain unknown.",
    {suspended:"2023-08-18",scheduled:"2023-08-29"});
  return rows;
}

function nyseIssuerCSV(options) {
  return [["Venue","Symbol","Class","Company","Issuer CIK","Jurisdiction","Party key","Instrument key",
    "Event day","Event","Event type","Trading suspended","Scheduled day","Record date","Basis","Received","Per shares held",
    "Cash per eligible share","Currency","Evidence","Filer CIK","Form","Section","Accession","Filing date",
    "Accepted ET","SEC index","Source","Exhibit","Catalogue date","Event through","Filed before",
    "Recorded through","Report cutoff","Limit"],
    ...nyseIssuerEvents(options).map(r=>[r.venue,r.symbol,"Common stock",r.name,r.cik,r.jurisdiction,
      r.party,r.instrument,r.event,r.title,r.type,r.suspended,r.scheduled,r.record,r.basis,r.received,r.held,r.cash,r.currency,
      r.detail,r.filer,r.form,r.section,r.accession,r.filed,r.acceptedET,r.index,r.primary,r.exhibit,r.recorded,
      options.through,options.filedBefore,options.knownThrough??null,options.asOf,
      "Selected filings. Local party and instrument keys only. No continuous listing or price history."])];
}

function mountNyseIssuerEvents(anchor) {
  const panel=tn("details",undefined,"health-section");
  panel.id="nyse-symbol-events";
  panel.append(tn("summary","NYSE symbol history · spin-offs and legal succession"));
  anchor.after(panel);
  panel.ontoggle=()=>{
    if (!panel.open || panel.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls");
    const query=tn("input"),kind=tn("select"),through=tn("input"),filed=tn("input"),
      track=tn("input"),known=tn("input"),status=tn("p",undefined,"val-note"),output=tn("div");
    status.setAttribute("role","status");
    query.type="search";
    query.placeholder="All events";
    query.maxLength=40;
    for (const [key,label] of [["all","All events"],["plan","Announcements"],["symbol","Names and symbols"],
      ["distribution","Spin-offs"],["succession","Legal succession"],["merger","Acquisition"],["notice","Removal notice"]])
      kind.add(new Option(label,key));
    filed.type=through.type=known.type="date";
    through.max=filed.max=report.as_of;
    track.type="checkbox";
    const labels=[];
    for (const [title,input] of [["Symbol or issuer CIK",query],["Event type",kind],["Events through",through],
      ["Filed before",filed],["Limit by catalogue date",track],["Recorded through",known]]) {
      const label=tn("label",title+" ");
      label.append(input);
      labels.push(label);
      controls.append(label);
      input.oninput=()=>paint();
    }
    function options() {
      return {asOf:report.as_of,through:through.value,filedBefore:filed.value,
        knownThrough:track.checked?known.value:undefined,query:query.value,kind:kind.value};
    }
    function reset() {
      query.value="";
      kind.value="all";
      through.value=filed.value=report.as_of;
      track.checked=false;
      known.value="2026-12-26";
      paint();
    }
    let selectedId=null;
    const download=tb("Export events CSV",()=>paint(true));
    function paint(save=false) {
      output.replaceChildren();
      download.disabled=true;
      labels.at(-1).hidden=known.disabled=!track.checked;
      try {
        const args=options(),rows=nyseIssuerEvents(args);
        if(!rows.length) {
          status.textContent=track.checked && known.value<"2026-12-26"
            ?"This catalogue was first recorded on 2026-12-26."
            :"No matching evidence in these filings. Listing status remains unknown.";
          return;
        }
        const distinct=new Set(rows.map(r=>r.party)).size,filers=new Set(rows.map(r=>r.cik)).size;
        status.textContent=rows.length+" observations · "+distinct+" legal parties · "+filers+
          " issuer CIKs · SEC EDGAR · recorded 2026-12-26";
        const detail=tn("div");
        detail.setAttribute("aria-live","polite");
        function inspect(r) {
          selectedId=r.id;
          const refs=tn("div",undefined,"monitor-controls");
          refs.append(documentLink("SEC index · "+r.accession,r.index),documentLink(r.form,r.primary));
          if (r.exhibit) refs.append(documentLink("Exhibit",r.exhibit));
          detail.replaceChildren(tn("h4",r.event+" · "+r.title+" · "+r.name),
            tn("p",r.detail),tn("p",r.jurisdiction+" · issuer CIK "+r.cik+
              " · local common stock key "+r.instrument,"val-note"),
            tn("p",r.section+" · filer CIK "+r.filer+" · accepted "+r.acceptedET+
              " ET · filed "+r.filed,"val-note"),refs);
        }
        const buttons=[];
        const table=disclosureTable("Dated NYSE common stock events",
          ["Event day","Symbol","Issuer","Issuer CIK","Legal party","Event evidence","Terms","Filed"],
          rows.map(r=>{
            const b=tb(r.title,()=>{
              buttons.forEach(other=>other.setAttribute("aria-pressed",String(other===b)));
              inspect(r);
            });
            b.setAttribute("aria-pressed","false");
            buttons.push(b);
            const terms=r.suspended?"Suspended · removal planned "+r.scheduled
              :r.scheduled?"Planned "+r.scheduled:r.received
              ?r.received+" per "+r.held+(r.record?" · record "+r.record:" · converted")
              :r.cash?r.currency+" "+r.cash.toFixed(2)+" per eligible share":null;
            return [r.event,r.symbol,r.name,r.cik,r.party,b,terms,r.filed];
          }));
        output.append(detail,table);
        // Do not reroute the workspace or change the selected security.
        const current=save ? Math.max(0,rows.findIndex(r=>r.id===selectedId)) : 0;
        buttons[current].setAttribute("aria-pressed","true");
        inspect(rows[current]);
        download.disabled=false;
        if(save) terminalCSV(nyseIssuerCSV(args),"nyse-events-before-"+args.filedBefore+".csv");
      } catch(error) {
        output.replaceChildren();
        download.disabled=true;
        status.textContent=error.message;
      }
    }
    controls.append(download,tb("Reset events",reset));
    panel.append(tn("p","Selected SEC filings for AA, ARNC and HWM. Search exact symbols or an issuer CIK. "+
      "Select an event to inspect the documents. Party keys apply only to this history. "+
      "These observations do not establish continuous listings, prices or screen eligibility.","val-note"),
      controls,status,output);
    reset();
  };
}
