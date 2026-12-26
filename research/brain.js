// Research text is loaded into memory by an explicit browser import.
let brainPassages = [];
let brainDocuments = [];
let brainCitations = new Set();
let brainSource = "";
let brainFilePage = 0;
let brainFileSheet = "";
let brainImportGeneration = 0;
let brainPrivateSnapshot = false;
let brainSnapshotDate = null;
function brainLibraryStore(mode, operation) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(Error("Local library storage is unavailable.")); return; }
    const request = indexedDB.open("yelsky-brain-library", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("indexes");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("indexes", mode);
      const item = operation(transaction.objectStore("indexes"));
      let value;
      item.onsuccess = () => { value = item.result; };
      transaction.oncomplete = () => { database.close(); resolve(value); };
      transaction.onerror = () => { database.close(); reject(transaction.error); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}
function brainLibraryStatus(index, name, suffix) {
  const coverage = index.coverage || {};
  const coverageLabel = coverage.status === "text_complete_originals_missing"
    ? "all indexed text received; original PDFs pending"
    : coverage.status === "source_files_pending" ? "PDFs verified; table files pending"
    : coverage.status === "complete" ? (coverage.verification ? "inventory coverage only; no independent hash verification" : "supplied manifest coverage verified") : coverage.status || "unverified";
  const privateNote = coverage.source === "private-kae"
    ? " · private KAE snapshot · expired sources excluded: " + (coverage.expired_documents || 0)
    : "";
  return index.passages.length + " passages loaded from " + name + privateNote + " · corpus coverage: " + coverageLabel +
    " · extracted PDFs " + (coverage.extracted_pdfs ?? "unknown") + " / " +
    (coverage.expected_pdfs ?? "unknown") + " · original PDFs " +
    (coverage.original_pdfs ?? (Array.isArray(index.original_pdfs) ? index.original_pdfs.length : 0)) +
    " / " + (coverage.expected_pdfs ?? "unknown") +
    " · supplemental PDFs " + (coverage.supplemental_pdfs ?? 0) +
    " · supplemental text files " + (coverage.supplemental_text_files ?? 0) +
    " · data files " + (coverage.indexed_data_files ?? 0) + " / " +
    (coverage.expected_data_files ?? "unknown") + ". " + suffix +
    " Verify tables and formulas against original PDFs.";
}
function validBrainReviewDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function brainReviewToday() {
  return new Intl.DateTimeFormat("sv-SE", {timeZone:"America/New_York"}).format(new Date());
}
function currentBrainIndex(index) {
  if (index?.coverage?.source !== "private-kae") return index;
  const today = brainReviewToday();
  const documents = index.documents.filter(d => index.coverage.generated_on === today && d.review_until >= today);
  const current = new Map(documents.map(d => [d.document_id, d]));
  const passages = index.passages.filter(p => {
    const d = current.get(p.document_id);
    return d && d.version_sha256 === p.version_sha256 && d.review_until === p.review_until &&
      d.source_path === p.source_path && d.title === p.title;
  });
  const expired = (Number.isInteger(index.coverage.expired_documents) ?
    index.coverage.expired_documents : 0) + index.documents.length - documents.length;
  return {...index, documents, passages, coverage:{...index.coverage,
    expired_documents:expired,
    status:expired ? "private KAE snapshot; expired reviews excluded" : "private KAE snapshot"}};
}
// A chunk pins one passage. Neither keyword search nor the reader can safely
// select the first match for a duplicate ID. Validate before save and restore.
function coherentBrainSources(index) {
  const manifest=new Map(), byDocument=new Map();
  const text=s=>typeof s==="string" && s.length>0 && s===s.trim() && !/[\u0000-\u001f]/.test(s);
  const metadata=r=>r && [r.document_id,r.title,r.source_path].every(text) &&
    (r.version_sha256==null || (typeof r.version_sha256==="string" && /^[a-f0-9]{64}$/.test(r.version_sha256))) &&
    (r.publication_date==null || validBrainReviewDate(r.publication_date)) &&
    (r.publication_year==null || (Number.isInteger(r.publication_year) && r.publication_year>=1000 &&
      r.publication_year<=9999 && (!r.publication_date || Number(r.publication_date.slice(0,4))===r.publication_year)));
  if(index.documents!=null && !Array.isArray(index.documents)) return false;
  for(const doc of index.documents||[]) {
    if(!metadata(doc) || manifest.has(doc.document_id)) return false;
    manifest.set(doc.document_id,doc);
  }
  for(const p of index.passages) {
    if(!metadata(p) || !text(p.chunk_id) || !p.text.trim()) return false;
    const doc=manifest.get(p.document_id);
    if(manifest.size && !doc) return false;
    // A page heading may differ from a manifest title. The source path and
    // supplied version bind the passage, including when no manifest exists.
    if(doc && (p.source_path!==doc.source_path ||
       (doc.version_sha256!=null && p.version_sha256!==doc.version_sha256))) return false;
    const prior=byDocument.get(p.document_id);
    if(prior && (p.source_path!==prior.source_path ||
       (p.version_sha256??null)!==prior.version || (!doc && p.title!==prior.title))) return false;
    const binding=prior||{source_path:p.source_path,title:p.title,version:p.version_sha256??null};
    for(const row of [doc,p]) {
      if(!row) continue;
      const year=row.publication_year??(row.publication_date?Number(row.publication_date.slice(0,4)):null);
      if(year!=null && binding.year!=null && year!==binding.year) return false;
      if(row.publication_date && binding.day && row.publication_date!==binding.day) return false;
      if(year!=null) binding.year=year;
      if(row.publication_date) binding.day=row.publication_date;
    }
    byDocument.set(p.document_id,binding);
  }
  return true;
}
function validBrainIndex(index) {
  if(!index || typeof index!=="object") return false;
  const privateKae = index?.coverage?.source === "private-kae";
  const documentsValid = privateKae
    ? validBrainReviewDate(index.coverage.generated_on) && Array.isArray(index.documents) && index.documents.length <= 1000 &&
      index.documents.every(d => d && typeof d.document_id === "string" &&
        typeof d.title === "string" && typeof d.source_path === "string" &&
        validBrainReviewDate(d.review_until) && /^[a-f0-9]{64}$/.test(d.version_sha256)) &&
      new Set(index.documents.map(d => d.document_id)).size === index.documents.length
    : !index.documents || (Array.isArray(index.documents) && index.documents.length <= 1000 &&
      index.documents.every(d => d && typeof d.document_id === "string" &&
        typeof d.title === "string" && typeof d.source_path === "string"));
  return index?.format === "yelsky-brain-pilot-v1" && Array.isArray(index.passages) &&
    index.passages.length <= 15000 && documentsValid &&
    index.passages.every(p => p &&
      typeof p.text === "string" && p.text.length <= 3000 &&
      typeof p.title === "string" && typeof p.source_path === "string" &&
      typeof p.document_id === "string" && typeof p.chunk_id === "string" &&
      (!privateKae || (validBrainReviewDate(p.review_until) &&
        /^[a-f0-9]{64}$/.test(p.version_sha256) &&
        p.chunk_id.startsWith(p.document_id + ":" + p.version_sha256 + ":")))) &&
    new Set(index.passages.map(p => p.chunk_id)).size === index.passages.length &&
    (privateKae || coherentBrainSources(index));
}
// Offline snapshots cannot prove subsequent revocation. Keep KAE snapshots in
// memory, expire them at the next review day, and never restore them silently.
function clearBrainEvidenceViews() {
  lastBrainDecision = null;
  for (const id of ["brain-results", "brain-file-reader", "brain-sources", "brain-market-evidence",
    "brain-market-answer", "brain-ai-result", "brain-evaluation-result"]) $(id)?.replaceChildren();
  if (typeof marketQuestionSources !== "undefined") marketQuestionSources = [];
}
function enforceBrainEligibility() {
  if (!brainPrivateSnapshot) return false;
  const today = brainReviewToday();
  const valid = new Set(brainDocuments.filter(d => brainSnapshotDate === today &&
    d.review_until >= today).map(d => d.document_id));
  const previous = brainPassages.length;
  const previousDocuments = brainDocuments.length;
  brainDocuments = brainDocuments.filter(d => valid.has(d.document_id));
  brainPassages = brainPassages.filter(p => valid.has(p.document_id) && p.review_until >= today);
  const eligible = new Set(brainPassages.map(p => p.chunk_id));
  for (const id of brainCitations) if (!eligible.has(id)) brainCitations.delete(id);
  if (!valid.has(brainSource)) brainSource = "";
  if (brainPassages.length !== previous || brainDocuments.length !== previousDocuments) {
    clearBrainEvidenceViews();
    $("brain-file-count").textContent = brainDocuments.length + " / " + brainDocuments.length + " files shown";
    $("brain-status").textContent = "Expired snapshot evidence removed. Re-export from the reviewed local library.";
    return true;
  }
  return false;
}
const brainStopWords = new Set(["the", "and", "for", "with", "from", "this", "that"]);
function brainTokens(value) {
  return (value.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(term => !brainStopWords.has(term));
}
function brainSearch(query, passages, limit = 20) {
  const terms = [...new Set(brainTokens(query))];
  if (!terms.length) return [];
  return passages.map(passage => {
    const body = passage.text.toLowerCase();
    const title = passage.title.toLowerCase();
    const score = terms.reduce((total, term) => total +
      (body.includes(term) ? 1 : 0) + (title.includes(term) ? 3 : 0), 0);
    return { passage, score };
  }).filter(result => result.score > 0 && (!brainSource || result.passage.document_id === brainSource))
    .sort((a, b) => b.score - a.score || a.passage.chunk_id.localeCompare(b.passage.chunk_id))
    .slice(0, limit).map(result => result.passage);
}
function brainWordSearch(query,passages,source="") {
  if(typeof query!=="string" || query.length>512 || !Array.isArray(passages)) return [];
  const terms=[...new Set(brainConceptWords(query))];
  if(!terms.length) return [];
  const results=[];
  for(const passage of passages) {
    if(source && passage.document_id!==source) continue;
    const title=new Set(brainConceptWords(passage.title));
    const body=new Set(brainConceptWords(passage.text));
    if(!terms.every(term=>body.has(term)||title.has(term))) continue;
    const score=terms.reduce((n,term)=>n+(body.has(term)?1:0)+(title.has(term)?3:0),0);
    results.push({passage,score});
  }
  return results.sort((a,b)=>b.score-a.score || a.passage.chunk_id.localeCompare(b.passage.chunk_id))
    .slice(0,20).map(r=>r.passage);
}
function brainCitation(passage) {
  return passage.title + (passage.page ? " · p. " + passage.page :
      passage.sheet ? " · " + passage.sheet + " rows " + passage.row_start + "–" + passage.row_end : " · section") +
    " · " + passage.source_path +
    (passage.publication_date ? " · " + passage.publication_date :
      passage.publication_year ? " · " + passage.publication_year : " · Undated") +
    (passage.version_sha256 ? " · version " + passage.version_sha256.slice(0, 12) : "") +
    " · " + passage.chunk_id;
}
function loadBrainDocuments(index) {
  brainDocuments = index.documents?.length ? index.documents : [...new Map(index.passages.map(p =>
    [p.document_id, { document_id: p.document_id, title: p.title,
      source_path: p.source_path, file_type: p.source_path.split(".").at(-1) }])).values()];
  brainSource = "";
  brainFilePage = 0;
  brainFileSheet = "";
  usePrivateBrainSource();
  renderBrainSources();
  renderBrainFileReader();
}
function renderBrainSources() {
  enforceBrainEligibility();
  const host = $("brain-sources");
  host.replaceChildren();
  const query = $("brain-files-filter").value.trim().toLowerCase();
  const documents = brainDocuments.filter(doc =>
    !query || (doc.title + " " + doc.source_path).toLowerCase().includes(query));
  $("brain-file-count").textContent = documents.length + " / " + brainDocuments.length + " files shown";
  for (const doc of documents.slice().sort((a, b) => a.title.localeCompare(b.title))) {
    const button = tb(doc.title + " · " + (doc.file_type || "text"), () => {
      brainSource = brainSource === doc.document_id ? "" : doc.document_id;
      brainFilePage = 0;
      brainFileSheet = "";
      usePrivateBrainSource();
      renderBrainSources();
      renderBrainFileReader();
      renderBrainSearch();
    });
    button.setAttribute("aria-pressed", String(brainSource === doc.document_id));
    host.append(button);
  }
}
function renderBrainFileReader() {
  enforceBrainEligibility();
  const host = $("brain-file-reader");
  host.replaceChildren();
  const doc = brainDocuments.find(item => item.document_id === brainSource);
  if (!doc) {
    host.append(tn("p", "Select a source file to read its extracted text, pages or table rows here.", "val-note"));
    return;
  }
  host.append(tn("h3", doc.title), tn("p", doc.source_path + " · " +
    (doc.file_type || "text") + (doc.version_sha256 ? " · SHA-256 " + doc.version_sha256.slice(0, 16) : ""), "val-note"));
  const all = brainPassages.filter(p => p.document_id === doc.document_id);
  const sheets = [...new Set(all.map(p => p.sheet).filter(Boolean))];
  if (sheets.length) {
    const label = tn("label", "Sheet");
    const select = tn("select");
    for (const name of sheets) {
      const option = tn("option", name);
      option.value = name;
      select.append(option);
    }
    if (!sheets.includes(brainFileSheet)) brainFileSheet = sheets[0];
    select.value = brainFileSheet;
    select.onchange = () => { brainFileSheet = select.value; brainFilePage = 0; renderBrainFileReader(); };
    label.append(select);
    host.append(label);
  }
  const passages = sheets.length ? all.filter(p => p.sheet === brainFileSheet) : all;
  if (!passages.length) {
    host.append(tn("p", "This file has no readable text in the imported index. Open its original source to inspect it.", "val-note"));
    return;
  }
  const pageCount = Math.ceil(passages.length / 8);
  brainFilePage = Math.max(0, Math.min(brainFilePage, pageCount - 1));
  const controls = tn("div", undefined, "brain-file-controls");
  const previous = tb("Previous", () => { brainFilePage--; renderBrainFileReader(); });
  previous.disabled = brainFilePage === 0;
  const next = tb("Next", () => { brainFilePage++; renderBrainFileReader(); });
  next.disabled = brainFilePage === pageCount - 1;
  const position = tn("label", "Page of extracted text ");
  const number = tn("input");
  number.type = "number"; number.min = "1"; number.max = String(pageCount);
  number.value = String(brainFilePage + 1);
  number.setAttribute("aria-label", "Extracted text page");
  number.onchange = () => { brainFilePage = Number(number.value) - 1; renderBrainFileReader(); };
  position.append(number, tn("span", " / " + pageCount));
  controls.append(previous, position, next);
  host.append(tn("p", passages.length + " text sections available. PDF pages are shown when present; spreadsheet rows are extracted values. Check original files before relying on tables or formulas.", "val-note"), controls);
  for (const passage of passages.slice(brainFilePage * 8, brainFilePage * 8 + 8)) {
    const card = tn("article", undefined, "brain-result");
    const cite = tb("Cite this section", () => {
      enforceBrainEligibility();
      if (!brainPassages.includes(passage)) return;
      brainCitations.add(passage.chunk_id);
      lastBrainDecision = null;
      cite.textContent = "Section cited";
      cite.disabled = true;
    });
    if (brainCitations.has(passage.chunk_id)) { cite.textContent = "Section cited"; cite.disabled = true; }
    card.append(tn("small", brainCitation(passage), "val-note"),
      tn("p", passage.text, "brain-passage"), cite);
    host.append(card);
  }
}
// Match complete words and phrases. Keep measures distinct (revenue vs profit,
// yield vs return on equity, and cash balances vs operating cash flow).
const brainConcepts=[
  ["revenue","revenues","sales","top line","topline"],
  ["net income","net profit","net earnings","bottom line"],
  ["operating income","operating profit"],
  ["operating cash","cash from operations","operating cash flow","net cash provided by operating activities"],
  ["cash and cash equivalents","cash and equivalents","cash balance"],
  ["capex","capital expenditures","capital expenditure","purchases of property plant and equipment"],
  ["equity","shareholders equity","stockholders equity"],
  ["debt","borrowings"],["research and development","r and d","r d"],
  ["auditor","auditors","accounting firm","audited"],
  ["engagement","engaged","hired","hire"],["dismissal","dismissed","dismiss"],
  ["competitor","competition","competitors","rival","rivals","competes","compete","competing"],
  ["subsidiary","subsidiaries"],["joint venture","joint ventures","ventures","venture"],
  ["chapter 11","bankruptcy"],["ceo","chief executive officer"],
  ["cfo","chief financial officer"],["bitcoin","btc"],["forecast","outlook","guidance"]
];
function brainConceptWords(value) {
  return value.toLowerCase().normalize("NFKC").replace(/['’]s\b/g,"")
    .match(/[\p{L}\p{N}]+/gu)||[];
}
function brainQuestionTerms(question) {
  if(typeof question!=="string" || question.length>320) return [];
  const words=brainConceptWords(question);
  const skip=new Set("a an and are at by can did do does during find for from has have how i in is me much of on or report reported show tell that the their to was were what when where which who with year".split(" "));
  const terms=new Map();
  for(let i=0;i<words.length;) {
    let hit=null,width=0;
    for(const group of brainConcepts) for(const phrase of group) {
      const size=phrase.split(" ").length;
      if(size>width && words.slice(i,i+size).join(" ")===phrase) {hit=group;width=size;}
    }
    if(hit) {
      terms.set(hit[0],{typed:words.slice(i,i+width).join(" "),phrases:hit});
      i+=width;
    } else {
      const word=words[i++];
      if(!skip.has(word)) terms.set(word,{typed:word,phrases:[word]});
    }
  }
  return terms.size<=18?[...terms.values()]:[];
}
function brainConceptRetrieve(question,passages,before,documentId="") {
  const terms=brainQuestionTerms(question),results=[];
  if(!terms.length || !Array.isArray(passages) || !validBrainReviewDate(before)) return [];
  const ambiguous=new Set(),seen=new Set();
  for(const p of passages) {
    if(seen.has(p?.chunk_id)) ambiguous.add(p?.chunk_id);
    seen.add(p?.chunk_id);
  }
  for(const p of passages) {
    if(![p?.document_id,p?.source_path,p?.chunk_id,p?.title,p?.text].every(v=>typeof v==="string" && v.trim()) ||
       ambiguous.has(p.chunk_id) || (documentId && p.document_id!==documentId) ||
       (p.version_sha256!==undefined && !/^[a-f0-9]{64}$/.test(p.version_sha256))) continue;
    const date=p.publication_date===undefined && Number.isInteger(p.publication_year)
      ? p.publication_year+"-12-31" : p.publication_date;
    if(!validBrainReviewDate(date) || date>=before ||
        (p.publication_year!=null && p.publication_year!==Number(date.slice(0,4)))) continue;
    const body=" "+brainConceptWords(p.text).join(" ")+" ";
    const title=" "+brainConceptWords(p.title).join(" ")+" ";
    const matches=[];
    let score=0,inText=false;
    for(const {typed,phrases} of terms) {
      const variants=[typed,...phrases.filter(t=>t!==typed)];
      const found=variants.find(t=>body.includes(" "+t+" "));
      const word=found || variants.find(t=>title.includes(" "+t+" "));
      if(!word) break;
      score+=(word===typed?3:1)+(found?2:0);
      if(found) inText=true;
      matches.push(word===typed?word:typed+" → "+word);
    }
    if(inText && matches.length===terms.length) results.push({passage:p,date,score,matches});
  }
  return results.sort((a,b)=>b.score-a.score || b.date.localeCompare(a.date) ||
    a.passage.chunk_id.localeCompare(b.passage.chunk_id)).slice(0,20);
}

// Public source links are reconstructed from validated filing receipts only.
// Do not put these extracts into a private index, notes, or saved library.
function brainFiledEvidence(snapshot,selected,question,before) {
  if(!validBrainReviewDate(snapshot?.as_of) || !validBrainReviewDate(before) ||
      before>snapshot.as_of) throw Error("Check the filing cutoff.");
  const docs=[];
  function add(r,title,section,text) {
    docs.push({title,text,publication_date:r.filed,section,document_id:r.accession,
      chunk_id:[r.cik,r.accession,section].join(":"),source_path:r.source,index:r.index});
  }
  if(snapshot.issuer_relationships) {
    for(const r of issuerRelationships(snapshot.issuer_relationships,snapshot.as_of,before)) {
      if(r.filed>=before) continue;
      if(r.kind==="competition") add(r,r.issuer,r.section,r.issuer+" · "+r.period+
        " · Competitor "+relationshipIssuers[r.competitor]+" · "+r.scope);
      if(r.kind==="auditor") for(const [date,action,firm] of r.events)
        add(r,r.issuer,r.section+" · "+action,r.issuer+" · Auditor · "+action+" · "+firm+" · "+date);
      if(r.kind==="subsidiaries") {
        add(r,r.issuer,r.section,r.issuer+" · "+r.period+" · Direct subsidiary "+r.direct+
          " · Partnership subsidiaries "+r.domestic+" domestic and "+r.foreign+" foreign.");
        for(const [name,place,group,count] of r.entities)
          add(r,r.issuer,r.section+" · "+name+(group?" · "+group:""),r.issuer+" · "+r.period+
            " · Additional subsidiary of "+r.direct+" · "+name+" · "+place+
            (group?" · "+group+" subsidiaries "+count:""));
      }
      if(r.kind==="ventures") for(const v of r.interests)
        add(r,r.issuer,r.section+" · "+v.name,r.issuer+" · "+r.period+" · Unconsolidated venture · "+
          v.name+" · Ownership "+v.b.toFixed(1)+"% · Investment and advances "+r.unit+" "+v.amount);
    }
  }
  if(snapshot.filing_events) {
    for(const e of filingEventHistory(snapshot.filing_events,before,before)) {
      if(e.corrected) continue;
      add({...e,source:e.passage},e.issuer,e.form+" · Item "+e.item+" · "+e.title,
        e.issuer+" · "+e.type+" · "+e.title+" · "+e.affected+" · "+e.detail+
        (e.effective?" · Reported effective date "+e.effective:"")+
        (e.condition?" · "+e.condition:""));
    }
  }
  if(snapshot.digital_asset_filings)
    for(const r of digitalMarketReview(snapshot.digital_asset_filings,snapshot.as_of,before)) {
      if(r.filed<before) add(r,r.issuer,"Digital assets",r.issuer+" · Bitcoin holdings · "+r.period+
        " · "+r.units.toLocaleString("en-US")+" BTC · Fair value USD "+r.fair.toLocaleString("en-US"));
    }
  if(!snapshot.sec_issuers || !Array.isArray(snapshot.rows)) return docs;
  const terms=new Set(brainConceptWords(question));
  const issuers=new Map();
  for(const row of snapshot.rows) {
    if(!row || typeof row.ticker!=="string" || typeof row.name!=="string" ||
        typeof row.cik!=="string" || !/^\d{10}$/.test(row.cik)) continue;
    const symbol=row.ticker.toLowerCase();
    if(row===selected || (/^[a-z0-9]{3,10}$/.test(symbol) && terms.has(symbol)))
      issuers.set(row.cik,row);
  }
  if(issuers.size>10) throw Error("Narrow the issuer list.");
  for(const row of issuers.values()) {
    if(!row.period_end || !row.metrics || !row.evidence) continue;
    const facts=publishedAnnualFacts([{cik:row.cik,period_end:row.period_end,
      values:row.metrics,evidence:row.evidence,period_starts:row.period_starts}],row.cik,before);
    for(const r of facts.values()) {
      if(Math.abs(r.value)>Number.MAX_SAFE_INTEGER) continue;
      const measure=r.key==="cash"?"cash and equivalents":r.key.replaceAll("_"," ");
      add({...r,source:r.url,index:r.url},row.ticker+" · "+row.name,r.tag,
        row.ticker+" · "+row.name+" · "+(r.instant?"Balance at ":"Annual period ended ")+
        r.end+" · "+measure+" · USD "+r.value.toLocaleString("en-US",{maximumFractionDigits:6}));
    }
  }
  return docs;
}

function initBrainSearchScope() {
  const label=tn("label","Search in "), scope=tn("select"), day=tn("input");
  scope.id="brain-search-scope";
  scope.add(new Option("Public SEC evidence","filings"));
  scope.add(new Option("Private library · keywords","keywords"));
  scope.add(new Option("Private library · whole words","words"));
  scope.add(new Option("Private library · dated concepts","concepts"));
  label.append(scope);
  const cutoff=tn("label","Published before ");
  day.type="date";
  day.id="brain-search-before";
  day.max=day.value=report.as_of;
  cutoff.append(day);
  const hint=tn("p","","val-note");
  function describe() {
    cutoff.hidden=["keywords","words"].includes(scope.value);
    hint.textContent=scope.value==="filings"?
      "Selected issuer or ticker · Annual USD facts and selected disclosures. Try “Who competes with PepsiCo?”":
      scope.value==="keywords"?"Partial matches in imported passages, including undated records.":
      scope.value==="words"?"Match all words in the title or text. Undated passages are included.":
      "Only cited passages published before the cutoff. Year-only records enter after year end.";
  }
  scope.onchange=()=>{describe();renderBrainSearch();};
  day.oninput=renderBrainSearch;
  $("brain-query").closest("label").before(label,cutoff,hint);
  $("brain-status").textContent="Search public SEC receipts now. A private research library is optional.";
  describe();
}
function usePrivateBrainSource() {
  const scope=$("brain-search-scope");
  if(scope?.value==="filings") {
    scope.value="keywords";
    scope.dispatchEvent(new Event("change"));
  }
}
function renderBrainSearch() {
  enforceBrainEligibility();
  const host = $("brain-results");
  host.replaceChildren();
  const query = $("brain-query").value.trim();
  if (!query) return;
  const mode=$("brain-search-scope")?.value || "keywords";
  const before=$("brain-search-before")?.value;
  let matches, evidence;
  if(mode==="keywords" || mode==="words") {
    if(!brainPassages.length) {host.append(tn("p","Choose Public SEC evidence or open a private index."));return;}
    matches=mode==="words"?brainWordSearch(query,brainPassages,brainSource):brainSearch(query,brainPassages);
  } else {
    if(!validBrainReviewDate(before) || before>report.as_of) {
      host.append(tn("p","Choose a publication cutoff through "+report.as_of+"."));
      return;
    }
    const filings=mode==="filings";
    try {
      const passages=filings?brainFiledEvidence(report,terminalState.selected,query,before):brainPassages;
      evidence=brainConceptRetrieve(query,passages,before,filings?"":brainSource);
    } catch {
      host.append(tn("p","Source verification failed. Check the selected records and cutoff."));
      return;
    }
    if(!evidence.length) {
      host.append(tn("p","Insufficient dated evidence for these terms in the selected sources."));
      return;
    }
    if(filings) {
      host.append(tn("h3",evidence.length+" SEC matches · structured filing extracts"));
      for(const {passage:p,matches:terms,date} of evidence) {
        const card=tn("article",undefined,"brain-result");
        card.append(tn("h4",p.title),tn("small","Filed "+date+" · "+terms.join(", "),"val-note"),
          tn("p",p.text,"brain-passage"),documentLink(p.section,p.source_path),
          tn("span"," · "),p.index===p.source_path ? tn("span",p.document_id) : documentLink(p.document_id,p.index));
        host.append(card);
      }
      return;
    }
    matches=evidence.map(r=>r.passage);
  }
  if (!matches.length) {
    host.append(tn("p", "No matching passage. Try different terms or open another source."));
    return;
  }
  host.append(tn("h3", matches.length + " relevant passages"));
  for (const passage of matches) {
    const card = tn("article", undefined, "brain-result");
    const pin = document.createElement("input");
    pin.type = "checkbox";
    pin.checked = brainCitations.has(passage.chunk_id);
    pin.setAttribute("aria-label", "Cite " + brainCitation(passage));
    pin.onchange = () => {
      enforceBrainEligibility();
      if (!brainPassages.includes(passage)) return;
      lastBrainDecision = null;
      if (pin.checked) brainCitations.add(passage.chunk_id);
      else brainCitations.delete(passage.chunk_id);
    };
    const label = tn("label", " Cite this passage");
    label.prepend(pin);
    const match=evidence?.find(e=>e.passage===passage);
    const publication=passage.publication_date || passage.publication_year;
    card.append(tn("h4", passage.title),
      tn("small", (publication ? "Historical research · published " + publication : "Research publication date unavailable")+
        (match?" · "+match.matches.join(", "):""), "val-note"),
      tn("p", passage.text, "brain-passage"),
      tn("small", brainCitation(passage), "val-note"), label);
    host.append(card);
  }
}
function brainNoteKey() {
  const row = terminalState.selected;
  return "yelsky.brain.notes." + (row ? securityKey(row) : "general");
}
function readBrainNotes() {
  try {
    const notes = JSON.parse(localStorage.getItem(brainNoteKey()) || "[]");
    return Array.isArray(notes) ? notes : [];
  } catch {
    return [];
  }
}
function renderBrainNews() {
  const host = $("brain-news");
  host.replaceChildren();
  const items = relevantBrainNews(terminalState.selected, report);
  host.append(tn("h4", "Dated company headlines · " + items.length));
  if (!items.length) host.append(tn("p", "No ticker-tagged headlines in this snapshot. Check filings and issuer releases separately.", "val-note"));
  for (const item of items) {
    const card = tn("article", undefined, "brain-news-item");
    card.append(tn("strong", item.title),
      tn("p", "Research topic: " + brainNewsTopic(item) + " · " + brainNewsQuestion(item), "val-note"),
      tn("p", item.summary || "Provider summary unavailable", "val-note"),
      tn("small", (item.publisher || "Publisher not supplied") + " · " + item.published_at_utc, "val-note"));
    const link = tn("a", "Open original article ↗");
    link.href = safeArticleLink(item);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    card.append(link, newsReaderControl(item));
    host.append(card);
  }
}
function renderBrainLearning() {
  const host = $("brain-learning");
  host.replaceChildren();
  const requested = Number($("brain-margin").value) / 100;
  const learning = learnedBrainMargin(readBrainNotes(), requested);
  host.append(tn("h4", "Feedback"), tn("p", learning.count +
    " verified long-candidate outcomes · " + learning.rejected_count +
    " verified rejected or watchlist outcomes · effective margin " +
    (learning.value * 100).toFixed(0) + "%", "val-note"));
  if (!learning.validated) host.append(tn("p", "The requested margin is active. A change requires ten verified long outcomes, five verified rejected or watchlist outcomes, recorded costs, and a later holdout that reduces net losing cases without excessive missed winners.", "val-note"));
  if (learning.adjustment) host.append(tn("p", "The required margin increased by " +
    (learning.adjustment * 100).toFixed(0) + " percentage points after larger forecast errors.", "val-note"));
}
function updateBrainNotes(row) {
  if (!row) return;
  const notes = readBrainNotes();
  let changed = false;
  for (const note of notes) {
    if (!note.evaluation) continue;
    const outcome = brainOutcome(note, row, report);
    if (outcome.status === "observed" && note.outcome?.status !== "observed") {
      note.outcome = outcome;
      changed = true;
    }
    if (note.evaluation.snapshot_id === report.snapshot_id ||
        note.rechecks?.at(-1)?.snapshot_id === report.snapshot_id) continue;
    const original = note.evaluation;
    const priorFiling = original.facts?.find(fact => fact.label === "Latest 10-Q accession")?.value;
    const currentNews = relevantBrainNews(row, report, original.evaluated_at_utc);
    const input = {
      today: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(new Date()),
      base: original.assumptions.base, bear: original.assumptions.bear,
      minimumMargin: learnedBrainMargin(notes, original.assumptions.minimum_margin).value,
      balanceVerified: original.assumptions.balance_reviewed && priorFiling === row.quarterly_filing?.accession,
      riskVerified: original.assumptions.risk_reviewed && !currentNews.length,
      newsReviewed: !currentNews.length,
      thesis: note.thesis, citations: note.citations,
      news: currentNews, lastReviewUtc: original.evaluated_at_utc,
    };
    const recheck = evaluateBrainEvidence(row, report, input);
    note.rechecks = [...(note.rechecks || []), recheck].slice(-20);
    changed = true;
  }
  if (changed) {
    try { localStorage.setItem(brainNoteKey(), JSON.stringify(notes)); }
    catch { $("brain-note-status").textContent = "Updated feedback could not be saved in this browser."; }
  }
}

function renderBrainCompany() {
  const host = $("brain-company");
  host.replaceChildren();
  const row = terminalState.selected;
  if (!row) {
    host.append(tn("p", "Select a company in Research terminal to pair sources with dated SEC facts. General research notes are available below.", "val-note"));
  } else {
    host.append(tn("h3", row.ticker + " · " + row.name),
      tn("p", "Research cutoff " + report.as_of + " · Annual period " + (row.period_end || "unavailable") +
        " · Dated close " + (row.market_price?.as_of || "unavailable"), "val-note"),
      tn("p", "Annual revenue " + money(row.metrics.revenue) +
        " · Annual free cash flow " + money(row.metrics.free_cash_flow) +
        " · Trailing free cash flow " + (row.trailing?.status === "available" ? money(row.trailing.free_cash_flow) : "unavailable"), "val-note"),
      tn("p", "Review this company: 1. Verify the filing. 2. Model base and bear values. 3. Cite a research passage. 4. Evaluate and save the dated decision.", "val-note"));
    const steps = tn("div", undefined, "terminal-actions");
    steps.append(tb("1 · Inspect SEC evidence", () => terminalTab("filing")),
      tb("2 · Open financial model", () => openValuation(row)),
      tb("3 · Search research", () => $("brain-query").focus()),
      tb("4 · Evaluate case", () => $("brain-base-value").focus()),
      tb("5 · Journal decision", () => navigateWorkspace("investments")));
    host.append(steps);
    if (brainModelSource?.ticker === row.ticker && brainModelSource.snapshot_id === report.snapshot_id)
      host.append(tn("p", "Model scenarios loaded: bear $" + brainModelSource.bear.toFixed(2) +
        " · base $" + brainModelSource.base.toFixed(2) + " · bull $" + brainModelSource.bull.toFixed(2) +
        ". Verify all assumptions before evaluating.", "val-note"));
  }
  if ($("brain-search-scope")?.value==="filings") renderBrainSearch();
  renderBrainFilingDigest(row);
  renderBrainNews();
  updateBrainNotes(row);
  renderBrainNotes();
  renderBrainLearning();
}
function renderBrainNotes() {
  const host = $("brain-notes");
  host.replaceChildren();
  for (const note of readBrainNotes().slice().reverse()) {
    const details = tn("details", undefined, "brain-saved-note");
    details.append(tn("summary", note.decision + " · " + note.created_at_utc),
      tn("p", note.thesis), tn("p", "Missing evidence / trigger: " + note.missing, "val-note"));
    details.append(tb("Download research note (.md)", () => {
      const evaluation = note.evaluation || {};
      const calculations = evaluation.calculations || {};
      const percentage = value => Number.isFinite(value) ? (value * 100).toFixed(1) + "%" : "Unavailable";
      const lines = ["# " + (note.ticker || "General") + " · research decision", "",
        "Private draft. Verify sources and redact account details before publishing.", "",
        "- Recorded: " + note.created_at_utc,
        "- Research cutoff: " + note.cutoff,
        "- Snapshot ID: " + note.snapshot_id,
        "- Annual period: " + (note.annual_period || "Unavailable"),
        "- Dated close: " + (note.price_date || "Unavailable"),
        "- Analyst decision: " + note.decision,
        "- Evidence classification: " + (evaluation.state || "Not evaluated"),
        "- Review date: " + (note.review_date || "Not set"), "",
        "## Thesis and opposing case", "", note.thesis, "",
        "## Scenario and company calculations", "",
        "- Base value per share: " + (evaluation.assumptions?.base ?? "Unavailable"),
        "- Bear value per share: " + (evaluation.assumptions?.bear ?? "Unavailable"),
        "- Valuation method: " + (evaluation.model_source?.method || "Analyst values entered manually"),
        "- Model snapshot: " + (evaluation.model_source?.snapshot_id || "Unavailable"),
        "- Maximum entry price at selected margin: " + (calculations.maximumEntryPrice ?? "Unavailable"),
        "- Annual FCF yield: " + percentage(calculations.annualFcfYield),
        "- Trailing FCF yield: " + percentage(calculations.trailingFcfYield),
        "- Market-cap basis: " + (calculations.capBasis || "Unavailable"), "",
        "## Missing evidence and review trigger", "", note.missing, "",
        "## Source references", "", ...(note.citations?.length ? note.citations.map(citation => "- " + citation) : ["- None recorded"]), "",
        "## Outcome and later review", "",
        note.outcome?.status === "observed" ? "Observed close " + note.outcome.close + " on " + note.outcome.date +
          "; corporate actions verified: " + !!note.outcome.verified : "Pending a later verified close.", ""];
      const name = "yelsky-" + String(note.ticker || "general").replace(/[^a-z0-9-]/gi, "-") +
        "-" + note.created_at_utc.slice(0, 10) + "-research-note.md";
      saveDownload(lines.join("\n"), name, "text/markdown;charset=utf-8");
    }));
    for (const citation of note.citations) details.append(tn("p", citation, "val-note"));
    const savedPrice = note.evaluation?.facts?.find(fact => fact.label === "Dated close");
    const currentPrice = terminalState.selected?.market_price;
    if (Number.isFinite(savedPrice?.value) && savedPrice.value > 0 &&
        Number.isFinite(currentPrice?.close) && currentPrice.as_of > savedPrice.date) {
      const change = (currentPrice.close / savedPrice.value - 1) * 100;
      details.append(tn("p", "Latest published close " + currentPrice.as_of + ": $" +
        currentPrice.close.toFixed(2) + " · " + change.toFixed(1) + "% from recorded close " +
        savedPrice.date + ". Check the original thesis against new filings and events.", "val-note"));
    }
    if (note.evaluation) details.append(tn("p", "Original evidence classification: " +
      note.evaluation.state + " · snapshot " + note.evaluation.snapshot_id, "val-note"));
    const latest = note.rechecks?.at(-1);
    if (latest) details.append(tn("p", "Automatic review on snapshot " + latest.snapshot_id +
      ": " + latest.state + (latest.gaps.length ? " · " + latest.gaps.join(" · ") : ""), "val-note"));
    if (note.outcome?.status === "observed") {
      details.append(tn("p", "Outcome at " + note.outcome.date + " · close $" +
        note.outcome.close.toFixed(2) + " · base forecast error " +
        note.outcome.base_error_pct.toFixed(1) + "%" +
        (Number.isFinite(note.outcome.net_change_pct) ?
          " · hypothetical net change " + note.outcome.net_change_pct.toFixed(1) + "% after recorded costs" :
          " · costs not recorded"), "val-note"));
      const verify = tb(note.outcome.verified ? "Outcome verified" : "Verify corporate actions and outcome", async () => {
        note.outcome.verified = true;
        const key = brainNoteKey();
        try { localStorage.setItem(key, JSON.stringify(readBrainNotes().map(item =>
          item.created_at_utc === note.created_at_utc ? note : item))); }
        catch { $("brain-note-status").textContent = "Outcome verification could not be saved."; return; }
        renderBrainNotes();
        renderBrainLearning();
        if ($("brain-save-private").checked) {
          try { await privateSaveRecord(key); $("brain-note-status").textContent = "Verified outcome saved in private storage."; }
          catch (error) { $("brain-note-status").textContent = "Verified outcome saved in this browser. Server copy: " + error.message; }
        }
      });
      verify.disabled = !!note.outcome.verified;
      details.append(verify);
    }
    host.append(details);
  }
}
initBrainSearchScope();
if(report.filing_events) mountFilingEventHistory($("brain-results"));
$("brain-import").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  const generation = ++brainImportGeneration;
  brainPrivateSnapshot = false;
  brainSnapshotDate = null;
  brainPassages = [];
  brainDocuments = [];
  lastBrainDecision = null;
  brainCitations.clear();
  brainSource = "";
  clearBrainEvidenceViews();
  renderBrainSources();
  renderBrainFileReader();
  try {
    if (file.size > 20_000_000) throw Error("Research index exceeds 20 MB.");
    const imported = JSON.parse(await file.text());
    if (generation !== brainImportGeneration) return;
    if (!validBrainIndex(imported))
      throw Error("Unsupported research index.");
    const index = currentBrainIndex(imported);
    brainPrivateSnapshot = index.coverage?.source === "private-kae";
    brainSnapshotDate = brainPrivateSnapshot ? index.coverage.generated_on : null;
    brainPassages = index.passages;
    $("brain-status").textContent = brainLibraryStatus(index, file.name, "Saving privately on this browser.");
    loadBrainDocuments(index);
    renderBrainSearch();
    if (brainPrivateSnapshot) {
      $("brain-status").textContent = brainLibraryStatus(index, file.name,
        "Tab only; re-export daily and after revocation. Offline revocations cannot be verified.");
      try { await brainLibraryStore("readwrite", store => store.delete("current")); }
      catch { if (generation === brainImportGeneration) $("brain-status").textContent += " Old saved copy could not be cleared."; }
      return;
    }
    try {
      await brainLibraryStore("readwrite", store => store.put({ index, name: file.name }, "current"));
      if (generation !== brainImportGeneration) return;
      $("brain-status").textContent = brainLibraryStatus(index, file.name, "Saved on this browser; use Remove saved library to clear it.");
    } catch {
      if (generation !== brainImportGeneration) return;
      $("brain-status").textContent = brainLibraryStatus(index, file.name, "Available in this tab only; browser storage failed.");
    }
  } catch (error) {
    if (generation === brainImportGeneration) $("brain-status").textContent = error.message;
  }
};
const forgetBrainLibrary = tb("Remove saved library", async () => {
  const generation = ++brainImportGeneration;
  brainPrivateSnapshot = false;
  brainSnapshotDate = null;
  brainPassages = [];
  brainDocuments = [];
  brainCitations.clear();
  brainSource = "";
  clearBrainEvidenceViews();
  $("brain-search-scope").value="filings";
  $("brain-search-scope").dispatchEvent(new Event("change"));
  renderBrainSources();
  renderBrainFileReader();
  try {
    await brainLibraryStore("readwrite", store => store.delete("current"));
    if (generation === brainImportGeneration)
      $("brain-status").textContent = "Saved research library removed from this browser. Decision notes remain available.";
  } catch {
    if (generation === brainImportGeneration)
      $("brain-status").textContent = "In-memory library removed; saved browser copy could not be removed.";
  }
});
forgetBrainLibrary.classList.add("brain-remove-library");
$("brain-import").closest(".brain-heading").append(forgetBrainLibrary);
const researchPlaybook = document.createElement("a");
researchPlaybook.href = "PASSION_PROJECT_PLAYBOOK.md";
researchPlaybook.textContent = "Research and publication playbook";
$("brain-import").closest(".brain-heading").append(researchPlaybook);
const restoreGeneration = brainImportGeneration;
brainLibraryStore("readonly", store => store.get("current")).then(async saved => {
  if (brainImportGeneration !== restoreGeneration || !saved?.index || !validBrainIndex(saved.index)) return;
  if (saved.index.coverage?.source === "private-kae") {
    $("brain-status").textContent = "Saved KAE snapshot is not restored automatically. Import a fresh reviewed export.";
    return;
  }
  const index = currentBrainIndex(saved.index);
  brainPassages = index.passages;
  $("brain-status").textContent = brainLibraryStatus(index, saved.name || "saved index",
    index.coverage?.expired_documents ? "Expired sources excluded; re-export after review." :
      "Saved on this browser; use Remove saved library to clear it.");
  loadBrainDocuments(index);
  renderBrainSearch();
}).catch(() => {});
$("brain-files-filter").oninput = renderBrainSources;
renderBrainFileReader();
$("brain-search").onclick = renderBrainSearch;
$("brain-query").oninput = renderBrainSearch;
$("brain-query").onkeydown = event => {
  if (event.key === "Enter") renderBrainSearch();
};
$("brain-save").onclick = async () => {
  enforceBrainEligibility();
  const thesis = $("brain-thesis").value.trim();
  const missing = $("brain-missing").value.trim();
  if (!thesis || !missing) {
    $("brain-note-status").textContent = "Complete the thesis and missing evidence fields.";
    return;
  }
  if (lastBrainDecision && !$("brain-review-date").value) {
    $("brain-note-status").textContent = "Set a review date to track the decision outcome.";
    return;
  }
  const costBps = Number($("brain-cost-bps").value);
  if (!$("brain-cost-bps").value.trim() || !Number.isInteger(costBps) || costBps < 0 || costBps > 1000) {
    $("brain-note-status").textContent = "Enter a hypothetical cost from 0 to 1,000 basis points per side.";
    return;
  }
  const citations = brainPassages.filter(p => brainCitations.has(p.chunk_id)).map(brainCitation);
  const row = terminalState.selected;
  const note = {
    evaluation: lastBrainDecision?.ticker === row?.ticker ? lastBrainDecision : null,
    created_at_utc: new Date().toISOString(),
    ticker: row?.ticker || null,
    snapshot_id: report.snapshot_id,
    cutoff: report.as_of,
    annual_period: row?.period_end || null,
    price_date: row?.market_price?.as_of || null,
    decision: $("brain-decision").value,
    cost_bps: costBps,
    review_date: $("brain-review-date").value || null,
    thesis, missing, citations,
  };
  try {
    const notes = readBrainNotes();
    notes.push(note);
    const key = brainNoteKey();
    localStorage.setItem(key, JSON.stringify(notes.slice(-100)));
    $("brain-note-status").textContent = "Decision saved with its source and snapshot dates in this browser.";
    renderBrainNotes();
    renderBrainLearning();
    if ($("brain-save-private").checked) {
      try { await privateSaveRecord(key); $("brain-note-status").textContent = "Decision saved in this browser and private storage."; }
      catch (error) { $("brain-note-status").textContent = "Decision saved in this browser. Server copy: " + error.message; }
    }
  } catch {
    $("brain-note-status").textContent = "Browser storage is unavailable. Copy your note before leaving.";
  }
};
$("brain-ai-draft").onclick = () => {
  enforceBrainEligibility();
  const status = $("brain-ai-status"), host = $("brain-ai-result");
  host.replaceChildren();
  const row = terminalState.selected;
  if (!row || !$("brain-ai-question").value.trim()) {
    status.textContent = "Select a company and enter a research question.";
    return;
  }
  const selected = brainPassages.filter(p => brainCitations.has(p.chunk_id)).slice(0, 8);
  status.textContent = "Hosted AI disabled. Local evidence checklist only; no question or passage was sent.";
  host.append(tn("p", "This is not an AI-generated answer. Verify the original source, dates, assumptions and contrary evidence before drawing a conclusion.", "val-note"));
  for (const passage of selected) host.append(tn("p", brainCitation(passage) + " · " + passage.text, "brain-passage"));
  if (!selected.length) host.append(tn("p", "Cite a reviewed research passage to add it to this checklist.", "val-note"));
};
window.addEventListener("focus", enforceBrainEligibility);
document.addEventListener("visibilitychange", enforceBrainEligibility);
setInterval(enforceBrainEligibility, 30_000);

// Compare only dated balances already in the public report. The annual extract
// can contain multiple accessions, so keep every receipt attached to its value.
function brainFilingDigest(row, snapshot, before, threshold, packet) {
  const cik = row?.cik;
  if (!snapshot?.sec_issuers || !snapshot.snapshot_id || typeof cik !== "string" ||
      !/^\d{10}$/.test(cik) || !Number(cik)) throw Error("Choose a published SEC issuer.");
  if (!publicFilingDay(snapshot.as_of) || !publicFilingDay(before) || before > snapshot.as_of)
    throw Error("Use a filing cutoff no later than " + snapshot.as_of + ".");
  if (![10, 20, 50].includes(threshold)) throw Error("Choose a supported review threshold.");
  const balances = [
    ["assets", "Assets", "Assets"],
    ["liabilities", "Liabilities", "Liabilities"],
    ["equity", "StockholdersEquity", "Stockholders’ equity"],
    ["cash", "CashAndCashEquivalentsAtCarryingValue", "Cash and equivalents"],
    ["current_assets", "AssetsCurrent", "Current assets"],
    ["current_liabilities", "LiabilitiesCurrent", "Current liabilities"],
    ["debt_current", "LongTermDebtCurrent", "Current portion of long-term debt"],
    ["debt_noncurrent", "LongTermDebtNoncurrent", "Noncurrent long-term debt"],
    ["property_plant_equipment", "PropertyPlantAndEquipmentNet", "Net PP&E"],
    ["retained_earnings", "RetainedEarningsAccumulatedDeficit", "Retained earnings / deficit"]
  ];
  const q = row.quarterly_filing;
  const identify=record=>record && typeof record==="object" && !Array.isArray(record) &&
    (record.cik===undefined || record.cik===cik) &&
    ["ticker","symbol"].every(key=>record[key]===undefined ||
      typeof row.ticker==="string" && record[key]===row.ticker) &&
    (record.currency===undefined || record.currency==="USD");
  const excluded=(entry,key)=>Object.hasOwn(entry.annual_exclusions||{},key) ||
    (entry.excluded_facts||[]).some(x=>x?.key===key && x.reason!=="after_report_date");
  const interim = q?.status === "available" && ["10-Q", "10-Q/A"].includes(q.form) &&
    identify(q) && Array.isArray(q.facts) && (q.cik===cik || typeof q.source_url==="string" || !row.history_path) &&
    ["excluded_facts","other_observations","comparative_facts"].every(k=>q[k]===undefined || Array.isArray(q[k]));
  const seen=new Map(), ambiguous=new Set();
  for (const proof of [...Object.values(row.evidence||{}), q,
      ...["facts","comparative_facts","other_observations","excluded_facts"].flatMap(k=>
        Array.isArray(q?.[k])?q[k]:[])]) {
    if (!proof?.accession || proof.form===undefined) continue;
    if (seen.has(proof.accession) && seen.get(proof.accession)!==proof.form)
      ambiguous.add(proof.accession);
    seen.set(proof.accession,proof.form);
  }
  // Unbound historical receipts require the issuer-specific companion
  // packet. An accession prefix identifies the filer, not necessarily
  // the registrant. Joint filings make prefix matching unreliable.
  const years = packet && packet.as_of===snapshot.as_of && packet.snapshot_id===snapshot.snapshot_id &&
    (packet.cik===undefined || packet.cik===cik) && Array.isArray(packet.history) ?
    packet.history.filter(y=>y?.period_end===row.period_end) : [];
  function supported(key, proof, amount) {
    if (!row.history_path && snapshot.financial_history_root===undefined) return true;
    if (snapshot.financial_history_root!==undefined || years.length!==1) return false;
    const year=years[0], other=year.evidence?.[key];
    return identify(year) && identify(other) && year.values?.[key]===amount &&
      !Object.hasOwn(year.annual_exclusions||{},key) && !Object.hasOwn(year.period_starts||{},key) &&
      ["tag","accession","filed"].every(k=>other[k]===proof[k]) &&
      (other.value===undefined || other.value===amount) && (other.end===undefined || other.end===row.period_end) &&
      other.start==null && (other.unit===undefined || other.unit==="USD") &&
      (other.taxonomy===undefined || other.taxonomy==="us-gaap") &&
      (other.form===undefined || ["10-K","10-K/A"].includes(other.form) &&
        (proof.form===undefined || proof.form===other.form));
  }
  // Never combine an eligible numeric value with another period's source.
  // The archived summaries used tag, accession and date only. Once a
  // producer binds a value, require the whole annual identity to agree.
  const conflicts = typeof filingDateConflicts === "function" ? filingDateConflicts([row]) : null;
  function receipt(proof, value, period, tag, annual, key) {
    const url = publishedIndex(cik, proof?.accession, proof?.filed, before);
    if (!url || !publicFilingDay(period) || proof.filed < period || proof.tag !== tag ||
        !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER ||
        !identify(proof) || ambiguous.has(proof.accession) || conflicts?.has(proof.accession) ||
        proof.start != null || (proof.key!==undefined && proof.key!==key) ||
        (proof.period_end!==undefined && proof.period_end!==period) ||
        (proof.basis !== undefined && proof.basis !== "point_in_time") ||
        (proof.end !== undefined && proof.end !== period) ||
        (proof.cik !== undefined && proof.cik !== cik) ||
        (proof.taxonomy !== undefined && proof.taxonomy !== "us-gaap") ||
        (proof.unit !== undefined && proof.unit !== "USD") ||
        (proof.currency !== undefined && proof.currency !== "USD") ||
        (proof.form !== undefined && (annual ? !["10-K","10-K/A"].includes(proof.form) : proof.form !== q.form)) ||
        (proof.source_url !== undefined && ![url,url+"l"].includes(proof.source_url))) return null;
    const bound=annual && (Object.hasOwn(proof,"value") ||
      ["cik","end","currency","unit","taxonomy","form"].every(k=>Object.hasOwn(proof,k)));
    if (annual && !bound && !supported(key,proof,value)) return null;
    if (bound && (
        proof.value !== value || proof.end !== period || proof.cik !== cik ||
        proof.taxonomy !== "us-gaap" || proof.unit !== "USD" || proof.currency !== "USD" ||
        !["10-K","10-K/A"].includes(proof.form))) return null;
    return {period, value, url, filed:proof.filed, accession:proof.accession};
  }
  function quarter(key, tag) {
    if (!interim || excluded(q,key)) return null;
    const rows = q.facts.filter(f => f?.key === key || f?.tag === tag);
    if (rows.length !== 1) return null;
    const [f] = rows;
    if (f.key !== key || f.accession !== q.accession || f.filed !== q.filed || f.end !== q.period_end ||
        f.unit !== "USD" || f.basis !== "point_in_time" || f.start != null) return null;
    // Earlier comparative balances are legitimate. A competing
    // observation for this same period is not an eligible comparison.
    for (const set of [q.other_observations, q.comparative_facts]) {
      if (set?.some(r=>(r?.key===key || r?.tag===tag) && r?.end===f.end &&
          (r.accession===undefined || r.accession===f.accession) &&
          (!identify(r) || ["value","filed","tag","basis","unit","key"].some(k=>r[k]!==f[k]) ||
           r.start!=null || r.form!==undefined && r.form!==q.form))) return null;
    }
    const fact = receipt(f, f.value, f.end, tag, false, key);
    if (!fact || (q.source_url != null && ![fact.url, fact.url+"l"].includes(q.source_url))) return null;
    return fact;
  }
  const rows = balances.map(([key, tag, name]) => {
    const annual = Object.hasOwn(row.annual_exclusions || {}, key) ||
      Object.hasOwn(row.period_starts || {}, key) ? null :
      receipt(row.evidence?.[key], row.metrics?.[key], row.period_end, tag, true, key);
    const interim = quarter(key, tag);
    const line = {key, name, tag, annual, interim, delta:null, percent:null, flagged:false};
    if (!annual || !interim) return {...line, reason:"Missing receipt"};
    const [from, to] = annual.period < interim.period ? [annual, interim] : [interim, annual];
    const days = (Date.parse(to.period)-Date.parse(from.period))/86400000;
    if (!days || days > 310) return {...line, reason:"Period gap"};
    if (from.accession === to.accession || from.filed >= to.filed) return {...line, reason:"Check filing order"};
    const delta = to.value - from.value;
    if (Math.abs(delta) > Number.MAX_SAFE_INTEGER) return {...line, reason:"Outside numeric range"};
    const percent = from.value > 0 ? 100 * delta / from.value : null;
    const sign = from.value * to.value < 0;
    const large = percent !== null && Number.isFinite(percent) && Math.abs(percent) >= threshold;
    return {...line, delta, percent:Number.isFinite(percent) ? percent : null, flagged:sign || large,
      reason:sign ? "Sign reversal" : large ? "Threshold" : percent === null ? "Nonpositive base" : "Within band"};
  });
  const annual = rows.find(r => r.annual)?.annual.period;
  const quarterEnd = rows.find(r => r.interim)?.interim.period;
  const matched = rows.filter(r => r.delta !== null);
  const quarterFirst=Boolean(annual && quarterEnd && quarterEnd < annual);
  // Derive each side from one filing. Never combine annual components from
  // different amendments or use the snapshot date as an availability date.
  function liquidityLine(name, numerator, difference=false) {
    const left=rows.find(r=>r.key===numerator), right=rows.find(r=>r.key==="current_liabilities");
    const empty=reason=>({name,reason,annual:null,interim:null,delta:null});
    if(left.delta===null || right.delta===null) return empty("Need comparable receipts");
    for(const item of [left,right]) {
      const proof=row.evidence[item.key];
      if((proof.end!=null && proof.end!==annual) || proof.start!=null ||
         (proof.basis!=null && proof.basis!=="point_in_time")) return empty("Check period");
    }
    function derive(side) {
      const a=left[side], b=right[side];
      if(a.accession!==b.accession || a.filed!==b.filed || a.period!==b.period) return null;
      if(a.value<0 || b.value<0 || (!difference && b.value===0)) return null;
      const value=difference?a.value-b.value:a.value/b.value;
      if(!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER) return null;
      return {...a,value,numerator:a.value,liabilities:b.value};
    }
    const first=derive("annual"), second=derive("interim");
    if(!first || !second) return empty("Check filing or inputs");
    const delta=quarterFirst?first.value-second.value:second.value-first.value;
    if(Math.abs(delta)>Number.MAX_SAFE_INTEGER) return empty("Outside numeric range");
    return {name,annual:first,interim:second,delta,difference,reason:"Matched filings"};
  }
  const liquidity=[
    liquidityLine("Current ratio · ×","current_assets"),
    liquidityLine("Cash and equivalents / current liabilities · ×","cash"),
    liquidityLine("Working capital · USD","current_assets",true)
  ];
  return {rows, liquidity, annual, quarterEnd, form:quarterEnd ? q.form : null,
    quarterFirst,
    matched:matched.length, rises:matched.filter(r => r.delta > 0).length,
    falls:matched.filter(r => r.delta < 0).length, flags:matched.filter(r => r.flagged).length};
}

function renderBrainFilingDigest(row) {
  const previous = $("brain-filing-digest");
  if (!report.sec_issuers || !row) { previous?.remove(); return; }
  const panel = tn("details", undefined, "health-section");
  panel.id = "brain-filing-digest";
  panel.open = previous?.open || false;
  const summary = tn("summary"), controls = tn("div", undefined, "monitor-controls");
  const date = tn("input"), limit = tn("select"), view = tn("select");
  date.type = "date";
  date.max = report.as_of;
  date.value = previous?.querySelector("input").value ?? report.as_of;
  for (const n of [10,20,50]) limit.add(new Option("±"+n+"%", n));
  limit.value = previous?.querySelector("select").value || "20";
  view.add(new Option("All balances", "all"));
  view.add(new Option("Flagged only", "flags"));
  view.add(new Option("Liquidity comparison", "liquidity"));
  for (const [title, control] of [["Digest filed before",date],["Review threshold",limit],["Show balances",view]]) {
    const label = tn("label", title+" ");
    label.append(control);
    controls.append(label);
  }
  const status = tn("p", "", "val-note"), result = tn("div");
  status.setAttribute("role","status");
  const heading = "SEC filing changes · " + row.ticker + " · CIK " + row.cik;
  const number = (v,signed=false) => v.toLocaleString("en-US", {
    maximumFractionDigits:6, signDisplay:signed ? "exceptZero" : "auto"
  });
  function cell(r) {
    if (!r) return "—";
    const link = tn("a", r.accession+" ↗");
    link.href = r.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const box = tn("div", number(r.value));
    box.append(tn("br"), link, tn("br"), "Filed "+r.filed);
    return box;
  }
  const needsHistory = row.history_path && report.financial_history_root===undefined &&
    Object.values(row.evidence||{}).some(r=>r && !Object.hasOwn(r,"value"));
  let packet, loading=false, failed=false;
  const retry=tn("button","Retry filing history");
  retry.type="button";
  retry.addEventListener("click",()=>{ failed=false; draw(); });
  function draw() {
    result.replaceChildren();
    summary.textContent = heading;
    if (needsHistory && !packet) {
      if (failed) {
        status.textContent="Issuer history could not be verified. Comparison withheld.";
        result.append(retry);
        return;
      }
      status.textContent=panel.open?"Checking filing receipts…":"Open to check issuer filing history.";
      if (!panel.open || loading) return;
      loading=true;
      verifiedAnnualHistory(row).then(data=>{ packet=data; },()=>{ failed=true; })
        .finally(()=>{ loading=false; if(panel.isConnected) draw(); });
      return;
    }
    let data;
    try { data = brainFilingDigest(row, report, date.value, Number(limit.value),packet); }
    catch (e) { status.textContent = e.message; return; }
    summary.textContent += " · " + data.matched + " comparable · " + data.flags + " flagged";
    status.textContent = data.matched ? "Of "+data.matched+" comparable balances, "+data.rises+" rose, "+
      data.falls+" fell and "+(data.matched-data.rises-data.falls)+" were unchanged." :
      "No comparable balances. Check the filing cutoff and available receipts.";
    if (!data.annual && !data.quarterEnd) return;
    const annual = "Annual · "+(data.annual || "unavailable");
    const quarterly = (data.form || "Quarterly")+" · "+(data.quarterEnd || "unavailable");
    if (view.value === "liquidity") {
      const count=data.liquidity.filter(r=>r.delta!==null).length;
      status.textContent=count+" of 3 liquidity measures comparable. Each pair uses one filing per period. "+
        "Current ratio divides current assets by current liabilities. Working capital subtracts current liabilities "+
        "from current assets. Ratio changes are in multiples. The review threshold applies to balances only.";
      function measure(item, difference) {
        if (!item) return "—";
        const box=cell(item);
        box.append(tn("div",number(item.numerator)+" USD"+(difference?" − ":" ÷ ")+number(item.liabilities)+" USD","val-note"));
        return box;
      }
      result.append(terminalTable(["Liquidity",...(data.quarterFirst?[quarterly,annual]:[annual,quarterly]),
        "Change","Evidence"],data.liquidity.map(item=>{
          const pair=[item.annual,item.interim].map(receipt=>measure(receipt,item.difference));
          return [item.name,...(data.quarterFirst?pair.reverse():pair),
            item.delta===null?"—":number(item.delta,true),item.reason];
        })));
      return;
    }
    const rows = data.rows.filter(r => view.value === "all" || r.flagged);
    if (!rows.length) { status.append(" No rows meet the review rule."); return; }
    const table = terminalTable(["Balance · USD", ...(data.quarterFirst ? [quarterly,annual] : [annual,quarterly]),
      "Change · USD", "Change %", "Review"], rows.map(r => {
        const label = tn("div",r.name);
        const tag = tn("div",r.tag,"val-note");
        tag.style.overflowWrap = "anywhere";
        label.append(tag);
        const pair = [cell(r.annual),cell(r.interim)];
        return [label,...(data.quarterFirst ? pair.reverse() : pair),
          r.delta === null ? "—" : number(r.delta,true),
          r.percent === null ? "—" : number(r.percent,true)+"%", r.reason];
      }));
    table.style.maxHeight = "440px";
    table.style.overflow = "auto";
    result.append(table);
  }
  controls.addEventListener("input",draw);
  panel.addEventListener("toggle",()=>{ if(panel.open && needsHistory && !packet) draw(); });
  panel.append(summary, controls, status, tn("p",
    (needsHistory?"Historical filing summaries checked against issuer history when available. ":"")+
    "SEC EDGAR · published 10-K and 10-Q balances, including amendments. Changes run from earlier to later, up to 310 days apart. Review flags mark sign reversals or moves at or above the threshold from a positive base. Dashes indicate unavailable comparisons. This check covers selected XBRL facts only.","val-note"), result);
  if (previous) previous.replaceWith(panel);
  else $("brain-status").after(panel);
  draw();
}
