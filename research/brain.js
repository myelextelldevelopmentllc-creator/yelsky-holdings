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
// Private imports have no authenticated account binding. Do not read the
// old shared IndexedDB slot. Retain explicit removal for existing users.
const brainTabLibrary="yelsky.brain.library.tab.v1";
function removeLegacyBrainLibrary() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("yelsky-brain-library",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("indexes");
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction("indexes","readwrite");
      tx.objectStore("indexes").delete("current");
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onabort=()=>{db.close();reject(tx.error);};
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
  const metadata=r=>r && !Object.hasOwn(r,"review_until") && r.retrieval!=="local-FTS5" &&
    [r.document_id,r.title,r.source_path].every(text) &&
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
    "brain-market-answer", "brain-ai-status", "brain-ai-result", "brain-evaluation-result"]) $(id)?.replaceChildren();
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

// Reuse the app's full publication index. Standalone reports must supply
// their own evidence. Never add a query's data to the shared date index.
function brainFilingConflicts(snapshot) {
  const disclosures=[snapshot.issuer_relationships,snapshot.digital_asset_filings,snapshot.filing_events]
    .filter(Array.isArray).flat();
  const current=typeof report!=="undefined" && snapshot===report && typeof publishedFilingDays!=="undefined";
  const records=current?[]:(snapshot.rows||[]);
  if(typeof filingDateConflicts==="function")
    return filingDateConflicts([...records,{event_evidence:disclosures}],current?publishedFilingDays:undefined);
  return new Set();
}

// Retain old three-field summary receipts for search. New bound receipts
// must be complete. Arithmetic always requires the full binding.
function brainAnnualProof(row,key,cik,period,index,instant,allowSummary) {
  const p=row.evidence?.[key];
  if(!p || Object.hasOwn(row.annual_exclusions||{},key) ||
     (p.key!==undefined && p.key!==key) || (p.period_end!==undefined && p.period_end!==period) ||
     (p.basis!==undefined && p.basis!==(instant?"point_in_time":"annual")) ||
     (p.source_url!==undefined && ![index,index+"l"].includes(p.source_url))) return false;
  if(allowSummary && !["value","end","taxonomy","unit","currency","cik","form"].some(k=>Object.hasOwn(p,k)))
    return true;
  return p.cik===cik && p.value===row.metrics[key] && p.end===period && p.taxonomy==="us-gaap" &&
    p.currency==="USD" && p.unit==="USD" && ["10-K","10-K/A"].includes(p.form);
}

// Relationships are assertions by a filing issuer. Only reviewed CIKs can
// connect across documents. Unidentified parties have filing-local IDs.
function brainRelationships(snapshot,before,conflicts) {
  const records=issuerRelationships(snapshot.issuer_relationships,before,before);
  const edges=[];
  for(const r of records) {
    if(conflicts.has(r.accession)) throw Error("Conflicting relationship dates.");
    const local=r.cik+"/"+r.accession+"/"+r.document+"/";
    const add=(from,to,text,section=r.section,period=r.period)=>{
      if(edges.length>=500) throw Error("Relationship limit.");
      edges.push({r,from,to,text,section,period,party:to.slice(local.length)});
    };
    if(r.kind==="competition") {
      add(r.cik,r.competitor,r.issuer+" · "+r.period+" · Competitor "+
        relationshipIssuers[r.competitor]+" · "+r.scope);
    } else if(r.kind==="auditor") {
      for(const [day,action,firm] of r.events)
        add(r.cik,local+firm,r.issuer+" · Auditor · "+action+" · "+firm+" · "+day,
          r.section+" · "+action,day);
    } else if(r.kind==="subsidiaries") {
      add(r.cik,local+r.direct,r.issuer+" · "+r.period+" · Direct subsidiary "+r.direct+
        " · Partnership subsidiaries "+r.domestic+" domestic and "+r.foreign+" foreign.");
      for(const [name,place,group,count] of r.entities)
        add(local+r.direct,local+name,r.issuer+" · "+r.period+" · Additional subsidiary of "+
          r.direct+" · "+name+" · "+place+(group?" · "+group+" subsidiaries "+count:""),
          r.section+" · "+name+(group?" · "+group:""));
    } else {
      for(const v of r.interests)
        add(r.cik,local+v.name,r.issuer+" · "+r.period+" · Unconsolidated venture · "+
          v.name+" · Ownership "+v.b.toFixed(1)+"% · Investment and advances "+r.unit+" "+v.amount,
          r.section+" · "+v.name);
    }
  }
  return edges;
}

// Current ticker associations select candidate rows only. Reconcile every
// listing of the issuer before showing an annual amount. Never infer a
// historical identity from today's ticker or use the last matching row.
function brainAnnualSearch(snapshot,selected,question,before,add,conflicts) {
  const terms=new Set(brainConceptWords(question)), symbols=new Map(), groups=new Map();
  for(const row of snapshot.rows) {
    if(typeof row?.cik!=="string" || !/^\d{1,10}$/.test(row.cik) || !Number(row.cik)) continue;
    const cik=row.cik.padStart(10,"0");
    if(!groups.has(cik)) groups.set(cik,[]);
    groups.get(cik).push(row);
    if(typeof row.ticker!=="string") continue;
    const symbol=row.ticker.toLowerCase();
    if(!/^[a-z0-9]{3,10}$/.test(symbol) || !terms.has(symbol)) continue;
    if(symbols.has(symbol) && symbols.get(symbol)[0]!==cik) return;
    symbols.set(symbol,[cik,row]);
  }
  const issuers=new Map(symbols.values());
  const chosen=typeof selected?.cik==="string"?selected.cik.padStart(10,"0"):null;
  if(groups.get(chosen)?.includes(selected)) issuers.set(chosen,selected);
  if(issuers.size>10) throw Error("Narrow the issuer list.");
  if(!issuers.size) return;
  for(const [cik,row] of issuers) {
    if(typeof row.name!=="string" || typeof row.ticker!=="string") continue;
    const listings=groups.get(cik);
    const copies=listings.map(item=>{
      if(!item.period_end || !item.metrics || !item.evidence) return new Map();
      return publishedAnnualFacts([{cik,period_end:item.period_end,values:item.metrics,evidence:item.evidence,
        period_starts:item.period_starts,annual_exclusions:item.annual_exclusions}],cik,before);
    });
    for(const [id,r] of copies[0]) {
      if(Math.abs(r.value)>Number.MAX_SAFE_INTEGER || conflicts.has(r.accession) ||
          listings.some(item=>!brainAnnualProof(item,r.key,cik,r.end,r.url,r.instant,true) ||
            item.evidence[r.key].form!==row.evidence?.[r.key]?.form) ||
          copies.some(copy=>!copy.has(id) || ["value","accession","filed","tag","start"].some(k=>copy.get(id)[k]!==r[k]))) continue;
      const measure=r.key==="cash"?"cash and equivalents":r.key.replaceAll("_"," ");
      add({...r,source:r.url,index:r.url,period:r.end},row.ticker+" · "+row.name,r.tag,
        row.ticker+" · "+row.name+" · "+(r.instant?"Balance at ":"Annual period ended ")+
        r.end+" · "+measure+" · USD "+r.value.toLocaleString("en-US",{maximumFractionDigits:6}));
    }
  }
}

// Public source links are reconstructed from validated filing receipts only.
// Do not put these extracts into a private index, notes, or saved library.
function brainFiledEvidence(snapshot,selected,question,before) {
  if(!validBrainReviewDate(snapshot?.as_of) || !validBrainReviewDate(before) ||
      before>snapshot.as_of) throw Error("Check the filing cutoff.");
  const docs=[],conflicts=brainFilingConflicts(snapshot);
  function add(r,title,section,text,period=r.period) {
    if(conflicts.has(r.accession)) return;
    docs.push({title,text,publication_date:r.filed,section,document_id:r.accession,cik:r.cik,period,
      chunk_id:[r.cik,r.accession,section].join(":"),source_path:r.source,index:r.index});
  }
  if(snapshot.issuer_relationships) {
    for(const {r,section,text,period} of brainRelationships(snapshot,before,conflicts))
      add(r,r.issuer,section,text,period);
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
  brainAnnualSearch(snapshot,selected,question,before,add,conflicts);
  return docs;
}

// The caller supplies a public report separately. Requests never contain
// documents, URLs, account identifiers, expressions or executable callbacks.
/**
 * @typedef {({before:string} & (
 *   {tool:"search",query:string} |
 *   {tool:"relationships",cik:string,competitionOnly:boolean} |
 *   {tool:"calculate",cik:string,measure:"current ratio"|"working capital",haircut:number} |
 *   {tool:"h10",base:string,quote:string,day:string}
 * ))} BrainToolRequest
 */
/** @returns {BrainToolRequest|null} */
function brainToolRequest(question,before,selectedCik) {
  if(typeof question!=="string" || question.length>320 || /[\x00-\x1f\x7f]/.test(question)) return null;
  const q=question.trim().replace(/ +/g," ").replace(/\?$/,"");
  const search=/^search (.+)$/i.exec(q);
  if(search) return {tool:"search",query:search[1],before};
  const graph=/^(who competes with|relationships) (.+)$/i.exec(q);
  if(graph) {
    const name=graph[2].toLowerCase();
    const cik=Object.keys(relationshipIssuers).find(id=>{
      const full=relationshipIssuers[id].toLowerCase();
      return name===id || name===full || name===full.replace(/^the /,"").replace(/, inc\.$| company$/,"");
    });
    return cik?{tool:"relationships",cik,competitionOnly:graph[1].toLowerCase()==="who competes with",before}:null;
  }
  const amount=/^(?:what is the )?(current ratio|working capital)(?: for CIK (\d{1,10}))?(?: with (0|[1-9]\d?|100)% haircut)?$/i.exec(q);
  if(amount) return {tool:"calculate",cik:amount[2]?.padStart(10,"0")??selectedCik,
    measure:amount[1].toLowerCase(),haircut:Number(amount[3]||0),before};
  const fx=/^H10 ([A-Z]{3})\/([A-Z]{3}) on (\d{4}-\d\d-\d\d)$/i.exec(q);
  return fx?{tool:"h10",base:fx[1].toUpperCase(),quote:fx[2].toUpperCase(),day:fx[3],before}:null;
}

function validBrainTool(request,asOf) {
  if(!request || typeof request!=="object" || Array.isArray(request)) return false;
  const keys=Reflect.ownKeys(request);
  const shape=(...args)=>keys.length===args.length+2 && ["tool","before",...args].every(k=>
    Object.getOwnPropertyDescriptor(request,k)?.value!==undefined);
  if(!keys.includes("tool") || !keys.includes("before") ||
      !keys.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(request,k),"value"))) return false;
  if(!validBrainReviewDate(asOf) || !validBrainReviewDate(request.before) ||
      request.before<"1900-01-01" || request.before>asOf) return false;
  switch(request.tool) {
    case "search":
      return shape("query") && typeof request.query==="string" && request.query.length<=300 &&
        /^[\p{L}\p{N} .,&'’?-]+$/u.test(request.query) && brainQuestionTerms(request.query).length>0;
    case "relationships":
      return shape("cik","competitionOnly") && typeof request.cik==="string" &&
        Object.hasOwn(relationshipIssuers,request.cik) && typeof request.competitionOnly==="boolean";
    case "calculate":
      return shape("cik","measure","haircut") && typeof request.cik==="string" &&
        /^\d{10}$/.test(request.cik) && Number(request.cik)>0 &&
        ["current ratio","working capital"].includes(request.measure) &&
        Number.isInteger(request.haircut) && request.haircut>=0 && request.haircut<=100;
    case "h10":
      return shape("base","quote","day") && validBrainReviewDate(request.day) &&
        [request.base,request.quote].every(v=>typeof v==="string" && /^[A-Z]{3}$/.test(v)) &&
        request.base!==request.quote;
    default: return false;
  }
}

function brainSecCitation(cik,accession,published,section,url,before) {
  const index=publishedIndex(cik,accession,published,before);
  const directory=index?.slice(0,index.lastIndexOf("/")+1);
  if(!directory || typeof url!=="string" || !url.startsWith(directory) ||
     !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}\.(htm|txt)(#:~:text=[A-Za-z0-9_.!~*'()%-]+)?$/.test(url.slice(directory.length)))
    throw Error("Invalid filing citation.");
  return {source:"SEC EDGAR",cik,accession,published,section,url};
}

function brainGraphTool(snapshot,{cik,competitionOnly,before},out) {
  const parents=new Map(), peers=new Map();
  const edge=r=>[r.cik,r.competitor,r.period,r.filed,r.accession,r.document].join("/");
  for(const {r,from,to,period,section,text,party} of brainRelationships(snapshot,before,brainFilingConflicts(snapshot))) {
    if(r.kind==="competition" ? from!==cik && to!==cik : competitionOnly || r.cik!==cik) continue;
    const id="F"+(out.facts.length+1);
    out.facts.push({id,kind:r.kind,from,to,period,text,
      citation:brainSecCitation(r.cik,r.accession,r.filed,section,r.source,before)});
    if(r.kind==="competition") {
      if(r.comparison && r.other) peers.set(edge(r.other),id);
      const reciprocal=peers.get(edge(r));
      if(reciprocal) out.inferences.push({inputs:[reciprocal,id],
        text:"Both issuers named each other as competitors in these reporting periods. Their markets may differ."});
    } else if(r.kind==="subsidiaries") {
      if(from===cik) parents.set(to,id);
      else if(parents.has(from)) out.inferences.push({inputs:[parents.get(from),id],
        text:r.issuer+" → "+r.direct+" → "+party+
          " · Two reported links. Ownership percentage and present control are unknown."});
    }
  }
}

function brainLiquidityTool(snapshot,{cik,measure,haircut,before},out) {
  const api=publishedSEC(snapshot);
  const rows=snapshot.rows.filter(r=>typeof r?.cik==="string" && r.cik.padStart(10,"0")===cik);
  const conflicts=brainFilingConflicts(snapshot);
  const operands=[];
  for(const key of ["current_assets","current_liabilities"]) {
    const {fact}=api.inspectAt(cik,key,before);
    if(!fact || fact.value<0 || conflicts.has(fact.accession) || !rows.length) return;
    // Old summary receipts did not bind value, period and issuer. Never
    // manufacture a binding or download a companion file from this tool.
    if(rows.some(row=>!brainAnnualProof(row,key,cik,fact.period,fact.index,true,false))) return;
    operands.push(fact);
  }
  const [assets,liabilities]=operands;
  const ratio=measure==="current ratio";
  if(["period","accession","filed","form"].some(k=>assets[k]!==liabilities[k]) || (ratio && !liabilities.value)) return;
  for(const [i,f] of operands.entries()) out.facts.push({id:"F"+(i+1),value:f.value,unit:f.unit,period:f.period,
    text:api.describe(f.metric).name+" · USD "+f.value,
    citation:brainSecCitation(cik,f.accession,f.filed,f.tag,f.index,before)});
  if(haircut) out.assumptions.push({id:"A1",text:"Reduce current assets by "+haircut+"%. Keep current liabilities unchanged."});
  for(const rate of haircut?[0,haircut]:[0]) {
    const adjusted=assets.value*((100-rate)/100);
    const value=ratio?adjusted/liabilities.value:adjusted-liabilities.value;
    if(!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER) throw Error("Outside numeric range.");
    out.calculations.push({label:measure+(rate?" · scenario":""),value,unit:ratio?"×":"USD",
      formula:(rate?"F1 × (1 − A1)":"F1")+(ratio?" ÷ F2":" − F2"),
      inputs:rate?["F1","F2","A1"]:["F1","F2"]});
  }
}

function brainFxTool(snapshot,{day,base,quote,before},out) {
  // The FX reader has an inclusive publication cutoff. Brain uses "before".
  const through=new Date(Date.parse(before)-86400000).toISOString().slice(0,10);
  const entry=officialFxBook(snapshot.fx_reference,through)
    .find(e=>e.source==="H10" && e.observation===day);
  const rate=officialFxCross(entry,base,quote);
  if(!rate) return;
  for(const leg of entry.rows.filter(r=>r.code===base || r.code===quote)) {
    const unit=leg.numerator+" per "+leg.denominator;
    out.facts.push({id:"F"+(out.facts.length+1),period:day,value:leg.value,unit,text:leg.value+" "+unit,
      citation:{source:entry.name,section:leg.code,published:entry.release,url:entry.link}});
  }
  if(!rate.original) out.calculations.push({label:rate.kind,unit:quote+" per "+base,value:rate.value,
    formula:rate.expression,inputs:out.facts.map(f=>f.id)});
}

/** @param {BrainToolRequest|null} request */
function runBrainTool(snapshot,request) {
  const empty=()=>({facts:[],assumptions:[],calculations:[],inferences:[]});
  const finish=(status,tool="denied",out=empty())=>({status,...out,
    audit:{tool,status,resultCount:out.facts.length}});
  if(!validBrainTool(request,snapshot?.as_of)) return finish("unsupported");
  const out=empty(), {tool,before}=request;
  try {
    if(typeof snapshot.snapshot_id!=="string" || !snapshot.snapshot_id.trim()) return finish("unavailable",tool);
    switch(tool) {
      case "search": {
        const docs=brainFiledEvidence(snapshot,null,request.query,before);
        for(const {passage:p,date} of brainConceptRetrieve(request.query,docs,before)) {
          out.facts.push({id:"F"+(out.facts.length+1),period:p.period,text:p.text,
            citation:brainSecCitation(p.cik,p.document_id,date,p.section,p.source_path,before)});
        }
        break;
      }
      case "relationships": brainGraphTool(snapshot,request,out); break;
      case "calculate": brainLiquidityTool(snapshot,request,out); break;
      case "h10": brainFxTool(snapshot,request,out); break;
    }
    if(!out.facts.length) return finish("no_match",tool);
    return finish("ok",tool,{...out,snapshotId:snapshot.snapshot_id,asOf:snapshot.as_of,before});
  } catch {
    return finish("unavailable",tool);
  }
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
  $("brain-ai-status").textContent="";
  $("brain-ai-result").replaceChildren();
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
  let cleared=true;
  try { sessionStorage.removeItem(brainTabLibrary); } catch { cleared=false; }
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
      if(!cleared) $("brain-status").textContent += " Previous tab copy could not be removed.";
      // Preserve the existing KAE import rule for pre-upgrade browser saves.
      try { await removeLegacyBrainLibrary(); }
      catch { if(generation===brainImportGeneration) $("brain-status").textContent+=" Old saved copy could not be cleared."; }
      return;
    }
    try {
      sessionStorage.setItem(brainTabLibrary,JSON.stringify({index,name:file.name}));
      $("brain-status").textContent = brainLibraryStatus(index, file.name, "Saved on this browser; use Remove saved library to clear it. Reload in this tab only.");
    } catch {
      $("brain-status").textContent = brainLibraryStatus(index, file.name,
        "Memory only. Tab storage unavailable or full. Reimport after reload."+
        (cleared?"":" Previous tab copy could not be removed."));
    }
  } catch (error) {
    if (generation === brainImportGeneration) $("brain-status").textContent =
      file.size>20_000_000?"Research index exceeds 20 MB.":"Unsupported research index.";
  }
};
const forgetBrainLibrary = tb("Remove saved library", async () => {
  const generation = ++brainImportGeneration;
  $("brain-import").value="";
  $("brain-files-filter").value="";
  $("brain-query").value="";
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
    sessionStorage.removeItem(brainTabLibrary);
    await removeLegacyBrainLibrary();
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
$("brain-import").closest(".brain-heading").querySelector("p").textContent=
  "Search public evidence or import a private JSON library. Ordinary imports can survive a reload in this tab if space permits. Reviewed KAE snapshots stay in memory. Use a separate browser profile on shared devices. Saved decisions remain on this browser.";
// A same-origin window with an opener can inherit sessionStorage. Only
// restore on a reload, never on an independent navigation or first visit.
try {
  if(performance.getEntriesByType("navigation")[0]?.type!=="reload") {
    sessionStorage.removeItem(brainTabLibrary);
  } else {
    const saved=JSON.parse(sessionStorage.getItem(brainTabLibrary));
    if(saved?.index && saved.index.coverage?.source!=="private-kae" && validBrainIndex(saved.index)) {
      brainPassages=saved.index.passages;
      $("brain-status").textContent=brainLibraryStatus(saved.index,saved.name,
        "Saved on this browser; use Remove saved library to clear it. Reload in this tab only.");
      loadBrainDocuments(saved.index);
      renderBrainSearch();
    }
  }
} catch { /* storage disabled or damaged. Do not restore unverified data. */ }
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
  // Notes can be synced. Private paths, titles, IDs and passages stay in
  // the library, including the copy inside an evaluated decision.
  const citations = [];
  brainPassages.forEach((passage,i)=>{
    if(brainCitations.has(passage.chunk_id)) citations.push("Private passage "+(i+1)+
      " in the original eligible set of "+brainPassages.length+". Recheck against the same import.");
  });
  const row = terminalState.selected;
  const note = {
    evaluation: lastBrainDecision && lastBrainDecision.ticker === row?.ticker ? {...lastBrainDecision,citations} : null,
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
function initBrainTools() {
  const input=$("brain-ai-question"), button=$("brain-ai-draft"), panel=input.closest("section");
  const status=$("brain-ai-status"), result=$("brain-ai-result");
  panel.querySelector("h3").textContent="Research public evidence";
  panel.querySelector("p").textContent="No model is connected. Search dated SEC filings, trace reported relationships or calculate from published figures. Questions stay in this tab. Private notes and imports are excluded.";
  const day=tn("input"), label=tn("label","Published before ");
  day.type="date";
  day.id="brain-tool-before";
  day.max=day.value=report.as_of;
  label.append(day);
  input.maxLength=320;
  input.spellcheck=false;
  input.autocomplete="off";
  input.placeholder="Who competes with PepsiCo?";
  button.textContent="Check evidence";
  const examples=tn("div",undefined,"terminal-actions");
  for(const [name,question] of [
    ["Competitors","Who competes with PepsiCo?"],["Subsidiaries","Relationships Prologis"],
    ["Filing search","Search Groupon auditor"],["Liquidity","Current ratio with 10% haircut"],
    ["Historical FX","H10 EUR/JPY on 2026-12-11"]]) {
    examples.append(tb(name,()=>{input.value=question;clear();input.focus();}));
  }
  const help=tn("details");
  help.append(tn("summary","Supported questions and limits"),
    tn("p","Start with Search and enter filing terms or a current ticker. Names and tickers select records in this snapshot. They do not establish historical identity."),
    tn("p","Use Relationships with Coca-Cola, PepsiCo, Groupon or Prologis. Results reflect selected filings. A missing link cannot rule out a relationship."),
    tn("p","Current ratio and Working capital use the selected issuer or add “for CIK 789019”. An optional “with 10% haircut” reduces current assets only. Enter a whole percent from 0 to 100."),
    tn("p","Use H10 EUR/JPY on YYYY-MM-DD for a historical reference rate. Both legs must appear in the same published column. No live prices or trades."));
  input.closest("label").before(examples,help,label);
  $("brain-file-reader").before(panel);
  const market=$("brain-market-ai");
  market.textContent="Check local sources";
  market.closest(".terminal-actions").nextElementSibling.textContent=
    "Hosted AI disabled. This separate market review searches the library in this tab. Source passages are untrusted text. Nothing is sent to a model.";
  function clear() {
    result.replaceChildren();
    status.textContent="";
  }
  input.oninput=day.oninput=clear;
  window.addEventListener("pagehide",()=>{input.value="";clear();});
  button.onclick=()=>{
    clear();
    const request=brainToolRequest(input.value,day.value,terminalState.selected?.cik);
    const out=runBrainTool(report,request);
    const messages={
      unsupported:"Unsupported question or cutoff. Choose an example and check the issuer or CIK.",
      unavailable:"Source verification failed or this snapshot lacks the required evidence.",
      no_match:"Insufficient eligible evidence before this date. Check coverage and filing dates.",
      ok:out.audit.tool+" · "+out.audit.resultCount+" facts · published before "+day.value
    };
    status.textContent="No model · "+messages[out.status];
    if(out.status!=="ok") return;
    result.append(tn("p","Snapshot "+out.snapshotId+" · "+out.asOf+
      ". Source text is untrusted. Verify each statement against the linked publication.","val-note"),tn("h4","Facts"));
    const list=tn("div");
    list.style.maxHeight="28rem";
    list.style.overflow="auto";
    for(const fact of out.facts) {
      const c=fact.citation, card=tn("article",undefined,"brain-result");
      card.append(tn("strong","["+fact.id+"] "+fact.text),
        tn("p","Period or event "+fact.period+" · Published "+c.published+
          (c.cik?" · CIK "+c.cik+" · "+c.accession:""),"val-note"),
        documentLink(c.source+" · "+c.section,c.url));
      list.append(card);
    }
    result.append(list);
    if(out.assumptions.length) result.append(tn("h4","Assumptions"));
    for(const a of out.assumptions) result.append(tn("p","["+a.id+"] "+a.text));
    if(out.calculations.length) result.append(tn("h4","Calculations"));
    for(const c of out.calculations) result.append(tn("p",c.label+" · "+c.value.toLocaleString("en-US",
      {maximumSignificantDigits:10})+" "+c.unit+" · "+c.formula+" ["+c.inputs.join(", ")+"]"));
    if(out.inferences.length) {
      const section=tn(out.inferences.length>4?"details":"div");
      if(section.tagName==="DETAILS") section.append(tn("summary",out.inferences.length+" reported paths"));
      section.append(tn("h4","Inferences"));
      for(const i of out.inferences) section.append(tn("p","["+i.inputs.join(", ")+"] "+i.text));
      result.append(section);
    }
  };
}
initBrainTools();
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
  const published = !!(snapshot.row_chunks?.length || snapshot.release_policy==="sec_issuers_v1" ||
    snapshot.financial_history_root!==undefined || Object.hasOwn(row,"history_path"));
  const interim = q?.status === "available" && ["10-Q", "10-Q/A"].includes(q.form) &&
    identify(q) && (q.end===undefined || q.end===q.period_end) &&
    (q.taxonomy===undefined || q.taxonomy==="us-gaap") &&
    Array.isArray(q.facts) && (q.cik===cik || typeof q.source_url==="string" || !published) &&
    ["excluded_facts","other_observations","comparative_facts"].every(k=>q[k]===undefined || Array.isArray(q[k]));
  // Unbound historical receipts require the issuer-specific companion
  // packet. An accession prefix identifies the filer, not necessarily
  // the registrant. Joint filings make prefix matching unreliable.
  const years = packet && packet.as_of===snapshot.as_of && packet.snapshot_id===snapshot.snapshot_id &&
    identify(packet) && Array.isArray(packet.history) ?
    packet.history.filter(y=>y?.period_end===row.period_end) : [];
  const seen=new Map(), ambiguous=new Set();
  for (const proof of [...Object.values(row.evidence||{}), q,
      ...years.flatMap(y=>Object.values(y.evidence||{})),
      ...["facts","comparative_facts","other_observations","excluded_facts"].flatMap(k=>
        Array.isArray(q?.[k])?q[k]:[])]) {
    if (!proof?.accession || proof.form===undefined) continue;
    if (seen.has(proof.accession) && seen.get(proof.accession)!==proof.form)
      ambiguous.add(proof.accession);
    seen.set(proof.accession,proof.form);
  }
  function supported(key, proof, amount) {
    if (!published) return true;
    if (snapshot.financial_history_root!==undefined || years.length!==1 ||
        row.history_path!=="index-financials/"+cik+".json") return false;
    const year=years[0], other=year.evidence?.[key];
    return identify(year) && identify(other) && year.values?.[key]===amount &&
      !Object.hasOwn(year.annual_exclusions||{},key) && !Object.hasOwn(year.period_starts||{},key) &&
      ["tag","accession","filed"].every(k=>other[k]===proof[k]) &&
      !!receipt(other,amount,row.period_end,proof.tag,true,key,true);
  }
  // Never combine an eligible numeric value with another period's source.
  // The archived summaries used tag, accession and date only. Once a
  // producer binds a value, require the whole annual identity to agree.
  const conflicts = typeof filingDateConflicts === "function" ? filingDateConflicts([row]) : null;
  function receipt(proof, value, period, tag, annual, key, companion=false) {
    const url = publishedIndex(cik, proof?.accession, proof?.filed, before);
    if (!url || !publicFilingDay(period) || proof.filed < period || proof.tag !== tag ||
        !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER ||
        !identify(proof) || ambiguous.has(proof.accession) || conflicts?.has(proof.accession) ||
        proof.start != null || (proof.key!==undefined && proof.key!==key) ||
        (proof.period_end!==undefined && proof.period_end!==period) ||
        (proof.basis !== undefined && proof.basis !== "point_in_time") ||
        (proof.end !== undefined && proof.end !== period) ||
        (proof.taxonomy !== undefined && proof.taxonomy !== "us-gaap") ||
        (proof.unit !== undefined && proof.unit !== "USD") ||
        (proof.currency !== undefined && proof.currency !== "USD") ||
        (proof.form !== undefined && (annual ? !["10-K","10-K/A"].includes(proof.form) : proof.form !== q.form)) ||
        (proof.source_url !== undefined && ![url,url+"l"].includes(proof.source_url))) return null;
    const bound=annual && (Object.hasOwn(proof,"value") ||
      ["cik","end","currency","unit","taxonomy","form"].every(k=>Object.hasOwn(proof,k)));
    if (annual && !companion && !bound && !supported(key,proof,value)) return null;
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
  const needsHistory = !!row.history_path && report.financial_history_root===undefined &&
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
