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
  let queueGeneration = 0;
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
  // The display borrows only direct, eligible decisions. A legacy graph weight
  // has no accounting basis and is never used for size, color or ranking.
  function comparisonKey(focal,v) {
    return JSON.stringify([focal,v.metric,v.start,v.end,v.currency,v.scope,v.basis,v.total,
      v.totalUrl,v.totalRef,v.totalDate]);
  }
  function exposurePreview(edges, settings, measures, metric, basisId) {
    const {focal, cutoff, reviewedThrough} = settings;
    const direct = snapshot(edges,{...settings,depth:1});
    const groups = new Map(), rows = [];
    for (const [id,[edge]] of direct) {
      const out = edge.source.kind==="issuer" && edge.source.cik===focal;
      const party = out ? edge.target : edge.source;
      const lane = edge.kind==="competes_with" ? "Competitor" :
        edge.kind==="owns" ? (out ? "Owned entity" : "Owner") : (out ? "Customer" : "Supplier");
      const row = {id,edge,out,party,lane,focal:out ? edge.source : edge.target,measure:null};
      rows.push(row);
      const saved = measures.get(id);
      if (!saved || saved.decision!==edge || !Number.isFinite(saved.at) || saved.at>reviewedThrough ||
          saved.input.metric!==metric || (out ? "revenue" : "procurement")!==metric) continue;
      const v = saved.input;
      let share;
      try { share = dependency(edge,v,cutoff,reviewedThrough); }
      catch { continue; } // The cutoff may now exclude one of the disclosures.
      const key = comparisonKey(focal,v);
      if (!groups.has(key)) groups.set(key,v);
      row.measure = {key,v,percent:share.percent,ratio:Number(v.part)/Number(v.total)};
    }
    const active = groups.has(basisId) ? basisId : groups.keys().next().value;
    for (const row of rows) {
      if (row.measure && row.measure.key!==active) row.measure = null;
    }
    return {rows,groups,active};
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
  // Store filter state only. Recompute every path against current review decisions.
  function graphHistory() {
    let states=[],index=-1;
    return {
      clear() { states=[]; index=-1; },
      get back() { return index>0; },
      get forward() { return index>=0 && index<states.length-1; },
      remember({focal,asOf,mode,direction,kind,depth}) {
        const item={focal,asOf,mode,direction,kind,depth};
        if(index>=0 && Object.keys(item).every(k=>states[index][k]===item[k])) return;
        states.splice(index+1);
        states.push(item);
        if(states.length>100) states.shift();
        index=states.length-1;
      },
      move(delta) {
        if(![1,-1].includes(delta) || !states[index+delta]) return null;
        index+=delta;
        return {...states[index]};
      }
    };
  }
  // The view export cannot be imported as a confirmation ledger. No notes,
  // worksheet values, reviewer names or arbitrary imported fields travel with it.
  function graphSelection(rows,opts) {
    const paths=snapshot(rows,opts);
    if(!paths.size) return null;
    const node=n=>n.kind==="issuer"?{kind:n.kind,cik:n.cik,name:n.name}:
      {kind:n.kind,legal_name:n.legal_name,jurisdiction:n.jurisdiction||"",
        identity_evidence_url:safeUrl(n.identity_evidence_url)};
    const links=[];
    for(const path of paths.values()) {
      const edge=path.at(-1);
      if(edge.candidate_id.startsWith("extracted-v2:"))
        throw Error("Export a review handoff for extracted records.");
      links.push({id:edge.candidate_id,source:node(edge.source),target:node(edge.target),
        kind:edge.kind,observed_at:edge.observed_at,reviewed_at:edge.reviewed_at,
        valid_from:edge.valid_from||null,valid_until:edge.valid_until||null,
        evidence_label:edge.evidence_label,evidence_url:safeUrl(edge.evidence_url),
        path:path.map(e=>e.candidate_id)});
    }
    return {format:"yelsky-reviewed-graph-v1",focal:opts.focal,depth:opts.depth,
      direction:opts.direction,kind:opts.kind,as_of:new Date(opts.cutoff).toISOString(),
      reviewed_through:new Date(opts.reviewedThrough).toISOString(),
      synthetic:links.some(e=>new URL(e.evidence_url).hostname.endsWith(".invalid")),links};
  }
  // Compare visibility within today's approved set. A review that has since
  // been revoked is excluded on both sides, even in retrospective mode.
  function compareReviewedPaths(rows,opts,earlier,mode,subset="changes",query="",scope="paths") {
    const previous=Date.parse(day(earlier))+86400000-1;
    if(typeof opts.focal!=="string" || !/^\d{10}$/.test(opts.focal) || !Number(opts.focal) ||
        previous>=opts.cutoff || !["then","now"].includes(mode) ||
        opts.reviewedThrough<opts.cutoff || (mode==="then" && opts.reviewedThrough!==opts.cutoff) ||
        !["changes","all","entered","left","rerouted","same"].includes(subset) ||
        typeof query!=="string" || !["paths","edge"].includes(scope))
      throw Error("Choose a comparison day before the graph date and check the review mode.");
    if(!Array.isArray(rows) || rows.length>MAX_ROWS ||
       new Set(rows.map(r=>r.candidate_id)).size!==rows.length)
      throw Error("Use one current review per cited relationship.");
    const baseline={...opts,cutoff:previous,reviewedThrough:mode==="then"?previous:opts.reviewedThrough};
    const left=snapshot(rows,baseline),right=snapshot(rows,opts);
    const items=[],counts={entered:0,left:0,rerouted:0,same:0};
    const term=query.trim().toLowerCase();
    const party=n=>n.kind==="issuer"?[n.cik,n.name]:[n.legal_name,n.jurisdiction];
    for(const id of new Set([...left.keys(),...right.keys()])){
      const before=left.get(id)||[],after=right.get(id)||[];
      const edge=(after.length?after:before).at(-1);
      const change=!before.length?"entered":!after.length?"left":
        before.length!==after.length || before.some((e,i)=>e.candidate_id!==after[i].candidate_id)?"rerouted":"same";
      counts[change]++;
      if(subset!=="all" && (subset==="changes"?change==="same":subset!==change)) continue;
      const steps=scope==="edge"?[edge]:[...before,...after];
      if(term && !steps.some(step=>[...party(step.source),...party(step.target),step.kind,step.evidence_label]
        .some(value=>typeof value==="string" && value.toLowerCase().includes(term)))) continue;
      items.push({edge,before,after,change});
    }
    return {items,counts,baseline,beforeSize:left.size,afterSize:right.size};
  }

  // Keep CCtCap evidence independent of private contract decisions. Mission
  // counts describe each carrier's scope at the notice, never a running sum.
  const crewBases=["Maximum","Mission order","Certification","Intent","Modification","Terms","Orders","Price premium","Payment"];
  function crewNotices(through, ceiling, {carrier="", basis="", sole=false, authority=""}={}) {
    if(day(through)>day(ceiling)) throw new Error("Choose a date within the report.");
    if(!["","SpaceX","Boeing"].includes(carrier) || !["",...crewBases].includes(basis) ||
       !["","NASA","NASA OIG"].includes(authority) || typeof sole!=="boolean")
      throw new Error("Select a published contract scope.");
    const nasa="https://www.nasa.gov/", release=nasa+"news-release/", blog=nasa+"blogs/commercialcrew/";
    const audit="https://oig.nasa.gov/wp-content/uploads/2026/06/final-report-ig-26-011-nasas-management-of-its-commercial-crew-program.pdf";
    const june=blog+"2022/06/01/nasa-to-purchase-additional-commercial-crew-missions/";
    const rows=[];
    function add(date,carrier,basis,reference,url,terms,details={}) {
      rows.push({date,published:date,carrier,basis,reference,url,terms,authority:"NASA",sole:false,
        value:null,total:null,ordered:null,options:null,...details});
    }
    for(const [name,maximum,ordered] of [["Boeing","4.2 billion","3.7 billion"],["SpaceX","2.6 billion","4.9 billion"]]) {
      add("2014-09-16",name,"Maximum","14-256",
        release+"nasa-chooses-american-companies-to-transport-u-s-astronauts-to-international-space-station-2/",
        "Potential firm fixed-price ceiling. At least one crewed test and two to six ISS rotations after certification.",
        {value:maximum});
      // Spaceport names the issue month only. Avoid claiming a publication day.
      add("2017-03-01",name,"Mission order","Spaceport · Feb 2017, PDF p. 9",
        nasa+"wp-content/uploads/2015/05/spm_feb_2017_2.pdf#page=9",
        "Four additional rotations after certification. No payment with the awards. Issue month only, shown from March 1.",
        {published:"2017-02",ordered:6});
      add("2026-06-30",name,"Orders","IG-26-011 · Fig. 1",audit+"#page=10",
        "Contract value of issued task orders through April 2026, rounded. Includes earlier changes.",
        {authority:"NASA OIG",value:ordered});
    }
    add("2015-05-27","Boeing","Mission order","15-105",
      release+"commercial-crew-milestones-met-partners-on-track-for-missions-in-2017/",
      "First rotation ordered before certification. Flight sequence remained open.",{ordered:1});
    add("2015-11-20","SpaceX","Mission order","15-224",
      release+"nasa-orders-spacex-crew-mission-to-international-space-station/",
      "First SpaceX rotation ordered before certification. Second of four guaranteed orders across both carriers.",{ordered:1});
    add("2015-12-18","Boeing","Mission order","15-240",
      release+"nasa-orders-second-boeing-crew-mission-to-international-space-station/",
      "Second Boeing rotation ordered. Third of four guaranteed orders across both carriers.",{ordered:2});
    add("2016-07-29","SpaceX","Mission order","16-080",
      release+"nasa-orders-second-spacex-crew-mission-to-international-space-station/",
      "Final guaranteed order. Standard rotation up to four crew, about 220 lb cargo and up to 210 days as a lifeboat.",{ordered:2});
    add("2019-11-14","Boeing","Price premium","IG-20-005 · PDF p. 30",
      "https://oig.nasa.gov/docs/IG-20-005.pdf#page=30",
      "Additional price agreed above the fixed prices for rotations three to six. Covers scheduling flexibility.",
      {authority:"NASA OIG",value:"287.2 million"});
    add("2020-11-10","SpaceX","Certification","Human rating",
      blog+"2020/11/10/nasa-certifies-first-commercial-human-spaceflight-system/",
      "NASA signed off on the crew transportation system ahead of Crew-1. No additional mission ordered here.");
    add("2022-06-01","SpaceX","Modification","February award · retrospective",june,
      "The June notice confirms the February 2022 award of Crew-7, Crew-8 and Crew-9. Firm fixed price, IDIQ.");
    add("2022-06-01","SpaceX","Intent","June purchasing notice",june,
      "Proposed sole-source change for five further crew flights. An award and price remained open.");
    add("2022-08-31","SpaceX","Modification","Crew-10 to Crew-14",
      nasa+"humans-in-space/nasa-awards-spacex-more-crew-flights-to-space-station/",
      "Five missions with cargo, lifeboat and recovery. Firm fixed price, IDIQ through 2030.",
      {value:"1,436,438,446",total:"4,927,306,350",sole:true,ordered:14});
    add("2025-11-24","Boeing","Terms","Revised order",
      blog+"2025/11/24/nasa-boeing-modify-commercial-crew-contract/",
      "Four missions ordered and two options. Uncrewed Starliner-1 cargo and validation, then up to three crew rotations subject to certification and Starliner-1 success.",
      {ordered:4,options:2});
    add("2026-06-30","SpaceX","Payment","IG-26-011 · PDF p. 26",audit+"#page=26",
      "OIG reports NASA paid this extra amount in total to accelerate two flights. No additional orders implied.",
      {authority:"NASA OIG",value:"17 million"});
    add("2026-09-18","SpaceX","Modification","Crew-15 to Crew-17",
      nasa+"missions/station/commercial-crew/nasa-awards-spacex-three-crew-flights-to-space-station/",
      "Three missions with cargo, lifeboat and recovery following May intent. Firm fixed price, IDIQ through 2030. Readiness dates in 2027 and 2028. Rounded amounts.",
      {value:"946 million",total:"5.92 billion",sole:true,ordered:17});
    return rows.filter(r=>r.date<=through && (!carrier||r.carrier===carrier) && (!basis||r.basis===basis) &&
      (!authority||r.authority===authority) && (!sole||r.sole)).sort((a,b)=>b.date.localeCompare(a.date));
  }
  function crewSourcing(r) {
    return r.sole?"Sole-source modification":r.basis==="Intent"?"Sole-source intent":"Unclassified";
  }
  function crewExport(rows,through) {
    if(through!==undefined && rows.some(r=>day(r.date)>day(through))) throw new Error("Choose eligible notices.");
    return [["Published","NASA CCtCap provider","Basis","Value (USD)","Post-change total (USD)","Sourcing",
      "Terms at notice","Missions ordered at notice","Options at notice","Reference","Eligible from","Published through","Authority","Source"],
      ...rows.map(r=>[r.published,r.carrier,r.basis,r.value??"Not stated",r.total??"Not stated",
        crewSourcing(r),r.terms,r.ordered,r.options,r.reference,r.date,through??"",r.authority,r.url])];
  }
  function relationshipQueue(data) {
    if (!data || data.format!=="yelsky-disclosed-relationships-v1" ||
        Object.hasOwn(data,"candidates")===Object.hasOwn(data,"decisions"))
      throw new Error("invalid_relationship_file");
    const ledger=Object.hasOwn(data,"decisions");
    const rows=ledger?data.decisions:data.candidates;
    if (!Array.isArray(rows) || !rows.length || rows.length>MAX_ROWS) throw new Error("invalid_relationship_rows");
    const edges=rows.map(parseEdge);
    if (new Set(edges.map(edge=>edge.candidate_id)).size!==edges.length)
      throw new Error("duplicate_candidate_id");
    return {edges,ledger};
  }
  // Selected public statements only. These do not enter the review queue,
  // bind graph identities, or establish active ownership intervals.
  function publicOwnershipEvidence(before,asOf) {
    if(day(before)>day(asOf)) throw Error("Choose a date within the report cutoff.");
    const lucid={issuer:"Lucid Group, Inc.",cik:"0001811210"};
    const rivian={issuer:"Rivian Automotive, Inc.",cik:"0001874178"};
    const usa="Lucid USA, Inc.", spv="Rivian JV SPV, LLC";
    const joint="Rivian and Volkswagen Group Technologies, LLC";
    const mind="Mind Robotics, Inc. and Mind Robotics, LLC";
    const rows=[];
    function filing(reporter,form,end,filed,accession,document) {
      const root="https://www.sec.gov/Archives/edgar/data/"+Number(reporter.cik)+"/"+accession.replaceAll("-","")+"/";
      return {...reporter,form,end,filed,accession,url:root+document,index:root+accession+"-index.htm"};
    }
    function add(source,section,topic,kind,when,party,target,statement,percent=null,basis=null) {
      if(source.filed<before) rows.push({...source,section,topic,kind,when,party,target,statement,percent,basis});
    }
    const agreement=filing(lucid,"10-Q","2024-09-30","2024-11-07","0001628280-24-046263","q3fy2410q-ex101.htm");
    add(agreement,"Exhibit 10.1 · pricing agreement","Lucid USA","Supply agreement","2024-10-01",
      "Panasonic Corporation of North America (PIDSA)",usa,
      "Seller to buyer on the agreement’s effective date. The contract provides no ownership evidence.");
    const subsidiaries=filing(lucid,"10-K","2025-12-31","2026-02-24","0001628280-26-011053","fy25form10-kxex211.htm");
    add(subsidiaries,"Exhibit 21.1 · Lucid USA","Lucid USA","Listing","2025-12-31",lucid.issuer,usa,
      "Listed as a significant subsidiary in Delaware. The entry gives no percentage or direct holder.");

    const annualDocument=name=>filing(rivian,"10-K","2025-12-31","2026-02-12","0001874178-26-000008",name);
    const annual=annualDocument("rivn-20251231.htm"), exhibit=annualDocument("ex-2112025subsidiaries.htm");
    const venture="Rivian joint venture", equityholder="Item 7 · Joint Venture Equityholder";
    const jvNote="Note 19 · Rivian and Volkswagen", mindNote="Note 19 · Mind Robotics";
    // The exhibit has no separate effective date. The reporting period is
    // retained on the source and never substituted for an acquisition date.
    for(const name of [spv,joint]) add(exhibit,"Exhibit 21.1 · Delaware",venture,"Listing",null,
      rivian.issuer,name,"Listed as a subsidiary in Delaware. The entry gives no percentage or direct holder.");
    add(annual,equityholder,venture,"Subsidiary",null,rivian.issuer,spv,
      "Rivian describes the holding company as wholly owned.");
    add(annual,equityholder,venture,"Equity",null,spv,joint,
      "Rivian identifies the holding company as the owner of this stake.","50","joint venture equity");
    add(annual,jvNote,venture,"Equity","2024-11","Volkswagen Group",joint,
      "Group interest at formation. Rivian reports it as a noncontrolling interest.","50","joint venture equity");
    add(annual,jvNote,venture,"Accounting",null,rivian.issuer,joint,
      "Rivian consolidates the variable interest entity as its primary beneficiary.");
    add(annual,mindNote,"Mind Robotics","Equity","2025-11",rivian.issuer,mind,
      "The seed financing disclosure covers both entities together.","53.5","resulting equity interest");
    add(annual,mindNote,"Mind Robotics","Accounting","2025-12-31",rivian.issuer,mind,
      "Rivian consolidates Mind Robotics as the primary beneficiary of a variable interest entity.");
    const strategic="Note 2 · Strategic investments · Mind Robotics";
    for(const [end,filed,accession,percent] of [
      ["2026-03-31","2026-04-30","0001874178-26-000035","37.6"],
      ["2026-06-30","2026-07-30","0001874178-26-000054","32.1"],
      ["2026-09-30","2026-10-29","0001874178-26-000066","31.2"]
    ]) {
      const quarter=filing(rivian,"10-Q",end,filed,accession,"rivn-"+end.replaceAll("-","")+".htm");
      if(end==="2026-03-31") add(quarter,strategic,"Mind Robotics","Accounting","2026-03",rivian.issuer,mind,
        "After the Series A financing, Rivian deconsolidated Mind Robotics and began using the equity method for its retained interest.");
      add(quarter,strategic,"Mind Robotics","Equity",end,rivian.issuer,mind,
        "Rivian reports one interest for the two entities together.",percent,"shares outstanding");
    }
    return rows.sort((a,b)=>a.filed.localeCompare(b.filed));
  }
  // Directly reported percentages are document observations, not graph edges.
  // Group disclosures and upper bounds cannot identify or rank a named party.
  function reportedDependencies(records,before,asOf) {
    if(day(before)>day(asOf) || !Array.isArray(records)) throw Error("Check the filing cutoff and archive.");
    const seen=new Set(), rows=[];
    const clean=s=>typeof s==="string" && /^[A-Za-z0-9]/.test(s) && s.length<=180 && !/[\x00-\x1f]/.test(s);
    for(const r of records) {
      if(!r || typeof r.cik!=="string" || !/^\d{10}$/.test(r.cik) || !Number(r.cik) ||
          typeof r.accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(r.accession) ||
          !Number(r.accession.slice(0,10)) || !Number(r.accession.slice(-6)) ||
          typeof r.document!=="string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.htm$/.test(r.document) ||
          r.form!=="10-K" || day(r.filed)<day(r.end) || r.filed>=asOf ||
          !clean(r.issuer) || !clean(r.section) || !Array.isArray(r.observations) || !r.observations.length)
        throw Error("Invalid annual concentration filing.");
      if(seen.has(r.accession)) throw Error("Duplicate filing.");
      seen.add(r.accession);
      if(r.filed>=before) continue;
      const root="https://www.sec.gov/Archives/edgar/data/"+Number(r.cik)+"/"+r.accession.replaceAll("-","")+"/";
      const items=new Set();
      for(const m of r.observations) {
        if(!m || !["revenue","procurement","government"].includes(m.metric) ||
           !clean(m.scope) || !clean(m.basis) || !["reported","approximate","ceiling"].includes(m.precision) ||
           !Number.isFinite(m.percent) || m.percent<0 || m.percent>100)
          throw Error("Check the reported percentage and basis.");
        const id=JSON.stringify([m.metric,m.scope,m.basis]);
        if(items.has(id)) throw Error("Duplicate observation.");
        items.add(id);
        let calculated=null;
        if("part" in m || "total" in m || "unit" in m) {
          if(m.precision!=="reported" || m.unit!=="USD millions" || !Number.isSafeInteger(m.part) ||
             !Number.isSafeInteger(m.total) || m.total<=0 || m.part<0 || m.part>m.total)
            throw Error("Incompatible reported amounts.");
          calculated=100*m.part/m.total;
        }
        rows.push({cik:r.cik,issuer:r.issuer,end:r.end,filed:r.filed,section:r.section,accession:r.accession,
          url:root+r.document,index:root+r.accession+"-index.htm",metric:m.metric,scope:m.scope,basis:m.basis,
          precision:m.precision,percent:m.percent,part:m.part,total:m.total,calculated,
          check:calculated!==null && Math.round(calculated)!==m.percent});
      }
    }
    return rows.sort((a,b)=>b.end.localeCompare(a.end)||a.issuer.localeCompare(b.issuer)||a.metric.localeCompare(b.metric));
  }
  function governmentComparisons(rows) {
    // Only the selected filings can supply either side of a comparison.
    const groups=new Map(), result=new Map();
    const key=(r,year,scope=r.scope)=>JSON.stringify([r.cik,year,scope]);
    for(const r of rows) if(r.metric==="government") {
      const id=key(r,Number(r.end.slice(0,4)));
      if(!groups.has(id)) groups.set(id,[]);
      groups.get(id).push(r);
    }
    for(const group of groups.values()) for(const r of group) {
      const year=Number(r.end.slice(0,4)), previous=groups.get(key(r,year-1))||[];
      const comparison={prior:null,status:"No prior year in selection",filedChange:null,ratioChange:null,
        partChange:null,totalChange:null,defense:null,residual:null};
      result.set(r,comparison);
      // The government share already contains this subset. A difference
      // within the same statement is only as precise as its filed inputs.
      if(r.scope==="US government" && r.precision==="reported") {
        const subset=(groups.get(key(r,year,"Defense Department subset"))||[]).filter(s=>
          s.accession===r.accession && s.end===r.end && s.basis===r.basis && s.precision==="reported");
        if(subset.length===1 && subset[0].percent<=r.percent) {
          comparison.defense=subset[0].percent;
          comparison.residual=r.percent-subset[0].percent;
        }
      }
      if(group.length!==1 || previous.length>1) {
        comparison.status="Multiple observations for one year";
        continue;
      }
      if(!previous.length) continue;
      const [prior]=previous;
      if(prior.filed>=r.filed || prior.end.slice(5)!==r.end.slice(5)) {
        comparison.status="Check fiscal ends or filing order";
        continue;
      }
      comparison.prior=prior;
      if(prior.basis!==r.basis) comparison.status="Denominator label changed";
      else if(prior.precision!=="reported" || r.precision!=="reported")
        comparison.status="Only reported shares are compared";
      else {
        comparison.status="Same customer scope and denominator";
        comparison.filedChange=r.percent-prior.percent;
        if(r.calculated!==null && prior.calculated!==null) {
          comparison.ratioChange=r.calculated-prior.calculated;
          comparison.partChange=r.part-prior.part;
          comparison.totalChange=r.total-prior.total;
        }
      }
    }
    return result;
  }
  function dependencyCSV(rows,before) {
    day(before);
    if(rows.some(r=>day(r.filed)>=before)) throw Error("Choose eligible filings.");
    const comparisons=governmentComparisons(rows);
    const check=r=>r?.calculated==null?"":r.check?"Review":"Within rounding";
    const header=["Filed before","CIK","Issuer","Fiscal end","Metric","Scope","Basis","Qualifier","Filed %",
      "Part (USD millions)","Total (USD millions)","Recomputed %","Rounding difference","Filed","Location","Accession","Form 10-K","Index"];
    if(comparisons.size) header.push("Government comparison","Prior fiscal end","Prior filed","Prior accession","Prior 10-K","Prior index",
      "Prior basis","Prior qualifier","Prior filed %","Prior recomputed %","Prior rounding difference","Change in filed shares (pp)",
      "Change in amount ratios (pp)","Change in group sales (USD millions)","Change in denominator sales (USD millions)",
      "Defense subset filed %","US government less defense (derived pp)");
    return [header,...rows.map(r=>{
      const cells=[before,r.cik,r.issuer,r.end,r.metric,r.scope,r.basis,r.precision,r.percent,
        r.part,r.total,r.calculated,check(r),r.filed,r.section,r.accession,r.url,r.index];
      const c=comparisons.get(r), p=c?.prior;
      if(comparisons.size) cells.push(c?.status,p?.end,p?.filed,p?.accession,p?.url,p?.index,p?.basis,p?.precision,p?.percent,
        p?.calculated,check(p),c?.filedChange,c?.ratioChange,c?.partChange,c?.totalChange,c?.defense,c?.residual);
      return cells;
    })];
  }
  if (typeof document === "undefined") {
    module.exports = {crewNotices, crewExport, reportedDependencies, governmentComparisons, dependencyCSV, publicOwnershipEvidence, relationshipQueue, graphHistory, graphSelection, compareReviewedPaths, exposurePreview, parseEdge, reviewedDecision, snapshot, dependency, filingQueue, evidenceKey};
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
    navigation.clear();
    findEdge.value="";
    searchScope.value="paths";
    earlierDay.value="";
    subset.value="changes";
    resetSelection();
    clearShares();
    recordNavigation();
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
  function governmentCell(c,row) {
    if(!c) return "—";
    const box=element("div"), p=c.prior;
    const signed=(n,digits=0)=>n.toLocaleString("en-US",{signDisplay:"exceptZero",minimumFractionDigits:digits,
      maximumFractionDigits:Math.max(digits,2)});
    if(c.residual!==null) box.append(element("div","Defense included. Derived from filed shares, "+
      row.percent+"% less "+c.defense+"% = "+signed(c.residual)+" pp outside Defense."));
    if(c.filedChange===null) box.append(element("div",c.status+". No annual change calculated."));
    else {
      box.append(element("div","Filed shares "+signed(c.filedChange)+" pp"));
      if(c.ratioChange!==null) {
        box.append(element("div","Amount ratios "+signed(c.ratioChange,2)+" pp"),
          element("div","Group sales "+signed(c.partChange)+" · total "+signed(c.totalChange)+" USD m"));
      }
    }
    if(p) {
      const proof=element("details");
      proof.append(element("summary","Prior "+p.end+" · "+p.precision+" "+p.percent+"%"),
        element("p",p.basis+" · filed "+p.filed+" · "+p.section));
      if(p.calculated!==null) proof.append(element("p","Recomputed "+p.calculated.toFixed(2)+"%"));
      citation(proof,"Prior statement ↗",p.url);
      proof.append(" · ");
      citation(proof,p.accession+" ↗",p.index);
      box.append(proof);
      if(p.check) box.append(element("div","Review prior rounding difference"));
    }
    return box;
  }
  function showDependencies(anchor) {
    const box=element("details",null,"health-section"), controls=element("div",null,"monitor-controls");
    box.id="reported-dependencies";
    const before=field(controls,"Filings before ","date");
    before.value=before.max=report.as_of;
    const issuer=field(controls,"Reporting issuer ",[["","All issuers"]]);
    const metric=field(controls,"Focus ",[["","All disclosures"],["revenue","Customer revenue"],
      ["procurement","Supplier purchases"],["government","Government sales"]]);
    const summary=element("p",null,"val-note"), output=element("div");
    summary.setAttribute("role","status");
    let shown=[];
    const save=action(controls,"Export disclosures",()=>{
      draw(false);
      if(!save.disabled && shown.length) terminalCSV(dependencyCSV(shown,before.value),"reported-dependencies-"+before.value+".csv");
    });
    function draw(reset) {
      output.replaceChildren();shown=[];save.disabled=true;
      const selected=issuer.value;
      if(reset) issuer.replaceChildren(new Option("All issuers",""));
      try {
        const data=reportedDependencies(report.reported_dependencies,before.value,report.as_of);
        if(reset) {
          for(const [cik,name] of new Map(data.map(r=>[r.cik,r.issuer])))
            issuer.add(new Option(name+" · "+cik,cik));
          if(data.some(r=>r.cik===selected)) issuer.value=selected;
        }
        shown=data.filter(r=>(!issuer.value||r.cik===issuer.value)&&(!metric.value||r.metric===metric.value));
        summary.textContent=shown.length+" observations in "+new Set(shown.map(r=>r.accession)).size+
          " annual filings before "+before.value+". Historical sample only. Overlapping groups and subsets must not be added.";
        if(!shown.length) {output.append(element("p","No matching filing in this archive."));return;}
        const comparisons=governmentComparisons(shown);
        const headers=["Reporter","Fiscal end","Focus","Group","Denominator","Disclosure","Amount check","SEC source"];
        if(comparisons.size) headers.push("Government sales · annual change");
        const rows=shown.map(r=>{
          const proof=element("details");
          proof.append(element("summary",r.filed+" · 10-K"),element("p",r.section));
          citation(proof,"Open statement ↗",r.url);
          proof.append(" · ");
          citation(proof,r.accession+" ↗",r.index);
          const qualifier={reported:"Reported ",approximate:"Approx. ",ceiling:"At most "}[r.precision];
          const ratio=r.calculated===null?"Amounts not used":
            r.part.toLocaleString("en-US")+" / "+r.total.toLocaleString("en-US")+" USD m = "+
              r.calculated.toFixed(2)+"%"+(r.check?" · Review rounding difference":"");
          const cells=[r.issuer,r.end,r.metric,r.scope,r.basis,qualifier+r.percent+"%",ratio,proof];
          if(comparisons.size) cells.push(governmentCell(comparisons.get(r),r));
          return cells;
        });
        if(comparisons.size) output.append(element("p","Changes use percentage points (pp) for matching annual groups and denominators. "+
          "Calculations use the original amounts before display rounding. Government sales do not measure award obligations.","val-note"));
        output.append(terminalTable(headers,rows));
        save.disabled=false;
      } catch(error) {summary.textContent=error.message;}
    }
    before.oninput=()=>draw(true);
    issuer.onchange=metric.onchange=()=>draw(false);
    box.append(element("summary","Reported customer, supplier and government concentration"),controls,summary,
      element("p","Source percentages retain their original precision. Amount checks use the displayed filing totals. "+
        "A group or ceiling does not establish an individual contract amount. These filings do not modify private reviews.","val-note"),output);
    anchor.before(box);
    draw(true);
  }
  if(typeof report!=="undefined" && report.reported_dependencies?.length && $("contract-scope"))
    showDependencies($("contract-scope"));
  function showCrewNotices(anchor) {
    const box=element("details",null,"health-section"), controls=element("div",null,"monitor-controls");
    box.id="crew-notices";
    const through=field(controls,"Published through ","date");
    through.value=through.max=report.as_of;
    const choose=(title,all,values)=>field(controls,title,[["",all],...values.map(x=>[x,x])]);
    const carrier=choose("Carrier ","All carriers",["Boeing","SpaceX"]);
    const basis=choose("Value basis ","All bases",crewBases);
    const authority=choose("Source ","All sources",["NASA","NASA OIG"]);
    const sourcing=field(controls,"Procurement ",[["","All notices"],["sole","Awarded sole-source changes"]]);
    const status=element("p",null,"val-note"), output=element("div");
    status.setAttribute("role","status");
    const current=()=>crewNotices(through.value,report.as_of,{carrier:carrier.value,basis:basis.value,
      authority:authority.value,sole:sourcing.value==="sole"});
    const save=action(controls,"Export NASA notices",()=>{
      const table=draw();
      if(table) terminalCSV(table,"crew-notices-"+through.value+".csv");
    });
    function draw() {
      output.replaceChildren();
      save.disabled=true;
      try {
        const rows=current();
        status.textContent=rows.length+" contract records through "+through.value+
          ". Historical selection. Ordered missions can include cargo. Options are separate. Values overlap and retain source precision. Only payment records identify spending.";
        if(!rows.length) return;
        const table=crewExport(rows,through.value);
        output.append(terminalTable(["Published","Carrier","Basis","Ordered at notice","USD","Terms","Evidence"],rows.map(r=>{
          const proof=element("span");
          citation(proof,r.authority+" · "+r.reference+" ↗",r.url);
          const scope=r.ordered===null?"—":r.ordered+(r.options===null?"":" + "+r.options+" options");
          const amount=r.value===null?"Not stated":r.value+(r.total?" · Post-change total "+r.total:"");
          return [r.published,r.carrier,r.basis+(r.sole?" · Sole source":""),scope,amount,r.terms,proof];
        })));
        save.disabled=false;
        return table;
      } catch(error) {status.textContent=error.message;}
    }
    through.oninput=carrier.onchange=basis.onchange=authority.onchange=sourcing.onchange=draw;
    box.append(element("summary","NASA · Commercial Crew contracts and transport terms"),controls,status,output);
    anchor.before(box);
    draw();
  }
  if(typeof report!=="undefined" && report.as_of && $("contract-scope")) showCrewNotices($("contract-scope"));
  function showPublicOwnership(anchor) {
    const box=element("details",null,"health-section"), controls=element("div",null,"monitor-controls");
    box.id="public-ownership-evidence";
    const before=field(controls,"SEC filings before ","date");
    before.max=before.value=report.as_of;
    const company=field(controls,"Filer ",[]), subject=field(controls,"Subject ",[]), type=field(controls,"Observation ",[]);
    const status=element("p",null,"val-note"), output=element("div");
    status.setAttribute("role","status");
    function options(select,title,choices) {
      const prior=select.value;
      select.replaceChildren(new Option(title,""));
      for(const [key,label] of new Map(choices)) select.add(new Option(label,key));
      if(prior && choices.some(([key])=>key===prior)) select.value=prior;
    }
    function draw() {
      output.replaceChildren();
      let rows;
      try { rows=publicOwnershipEvidence(before.value,report.as_of); }
      catch(error) {
        for(const select of [company,subject,type]) select.replaceChildren();
        status.textContent=error.message;
        return;
      }
      const selected=[company,subject,type].filter(control=>control.value);
      options(company,"All filers",rows.map(r=>[r.cik,r.issuer]));
      if(company.value) rows=rows.filter(r=>r.cik===company.value);
      options(subject,"All subjects",rows.map(r=>[r.topic,r.topic]));
      if(subject.value) rows=rows.filter(r=>r.topic===subject.value);
      options(type,"All observations",rows.map(r=>[r.kind,r.kind]));
      if(type.value) rows=rows.filter(r=>r.kind===type.value);
      const count=new Set(rows.map(r=>r.accession)).size;
      status.textContent=rows.length+(rows.length===1?" observation · ":" observations · ")+
        count+(count===1?" SEC filing before ":" SEC filings before ")+before.value+
        ". Showing selected public disclosures in filing order."+
        (selected.some(control=>!control.value)?" Filters without eligible entries were cleared.":"");
      if(!rows.length) {
        output.append(element("p","No selected filing was public before this date."));
        return;
      }
      const table=terminalTable(["Filed","Filer","Observation","From → to","Reported detail","Source"],rows.map(r=>{
        const filer=element("div",r.issuer), direction=element("div",r.party), fact=element("div"), proof=element("div");
        filer.append(element("div","CIK "+r.cik));
        direction.append(element("div","→ "+r.target));
        if(r.percent!==null) fact.append(element("strong",r.percent+"% · "+r.basis));
        fact.append(element("div",r.statement));
        proof.append(element("div",r.form+" · period ended "+r.end));
        citation(proof,r.section+" ↗",r.url);
        proof.append(element("br"));
        citation(proof,r.accession+" ↗",r.index);
        return [r.filed,filer,r.kind+" · "+(r.when??"Date unstated"),direction,fact,proof];
      }));
      table.tabIndex=0;
      table.setAttribute("role","region");
      table.setAttribute("aria-label","SEC relationship observations in filing order");
      output.append(table);
    }
    before.oninput=company.onchange=subject.onchange=type.onchange=draw;
    box.append(element("summary","SEC · Subsidiaries, joint ventures and ownership history"),controls,status,
      element("p","The cutoff uses SEC publication dates. It cannot show when an analyst reviewed a filing. "+
        "Arrows follow the stated relationship. "+
        "A subsidiary listing or accounting decision alone cannot establish voting rights or a direct equity stake. "+
        "The sample leaves gaps between observations and makes no changes to private reviews.","val-note"),output);
    anchor.before(box);
    draw();
  }
  if(typeof report!=="undefined" && report.as_of && $("contract-scope")) showPublicOwnership($("contract-scope"));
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
    ++queueGeneration;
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
  if(typeof report!=="undefined" && Array.isArray(report.issuer_relationships) &&
      report.issuer_relationships.some(r=>r?.accession==="0001628280-26-010047" &&
        r.cik==="0000021344" && r.filed==="2026-02-20" && r.filed<report.as_of &&
        r.document==="ko-20251231.htm" && r.competitor==="0000077476"))
    action(actions,"Review Coca-Cola competition disclosure",()=>loadQueue([parseEdge({
      candidate_id:"ko-pep-competition-fy2025",
      source:{kind:"issuer",cik:"0000021344",name:"The Coca-Cola Company"},
      target:{kind:"issuer",cik:"0000077476",name:"PepsiCo, Inc."},
      kind:"competes_with",observed_at:"2026-02-20T14:46:32Z",
      evidence_url:"https://www.sec.gov/Archives/edgar/data/21344/000162828026010047/ko-20251231.htm",
      evidence_label:"FY2025 Form 10-K · Item 1 · Competition · Coca-Cola names PepsiCo in many countries."
    })]));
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
  const navigationBar = element("div",null,"terminal-actions");
  navigationBar.setAttribute("role","group");
  const navigation = graphHistory();
  const back = action(navigationBar,"Back",()=>applyNavigation(-1));
  const forward = action(navigationBar,"Forward",()=>applyNavigation(1));
  let visibleSettings=null;
  function saveCitations(file,name) {
    const data=new Blob([JSON.stringify(file,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(data),link=element("a");
    link.href=url;
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const saveView = action(navigationBar,"Export cited paths",()=>{
    try {
      if (!visibleSettings) return;
      const file=graphSelection(imported.edges.map(decisionFor).filter(Boolean),visibleSettings);
      if(!file) { renderGraph(); return; }
      saveCitations(file,"yelsky-reviewed-paths.json");
    } catch(error) {summary.textContent=error.message;}
  });
  saveView.disabled=true;
  navigationBar.setAttribute("aria-label","Relationship navigation history");
  filters.append(grid,navigationBar,summary,element("p",
    "Graph only · UTC day end or now, whichever is earlier. Rejected and revoked records remain excluded. Unknown effective dates do not establish continuing activity. Paths do not imply control or financial exposure.","val-note"));
  const diffPanel=element("details"),diffControls=element("div",null,"monitor-controls");
  diffPanel.id="reviewed-snapshot-diff";
  const earlierDay=field(diffControls,"Earlier snapshot UTC","date");
  const changeNames={entered:"Entered view",left:"Left view",rerouted:"Route changed",same:"Same route"};
  const subset=field(diffControls,"Path status",[
    ["changes","All changes"],["all","All cited relationships"],...Object.entries(changeNames)
  ]);
  const searchScope=field(diffControls,"Search scope",[["paths","Both complete paths"],["edge","Final relationship only"]]);
  const findEdge=field(diffControls,"Find party or citation","search");
  const diffStatus=element("p",null,"val-note"),diffOutput=element("div");
  diffStatus.setAttribute("role","status");
  diffPanel.append(element("summary","Compare reviewed paths"),diffControls,
    element("p","Both dates use the current decision set. Changes reflect visibility or the selected shortest path. Ties follow queue order. No inference of contract starts, terminations or control.","val-note"),
    diffStatus,diffOutput);
  filters.append(diffPanel);
  function drawComparison(page=0){
    diffOutput.replaceChildren();diffStatus.textContent="";
    if(!diffPanel.open) return;
    if(!visibleSettings || !earlierDay.value){
      diffStatus.textContent="Choose a focal issuer and an earlier day to compare.";
      return;
    }
    try{
      const comparison=compareReviewedPaths(imported.edges.map(decisionFor).filter(Boolean),
        visibleSettings,earlierDay.value,mode.value,subset.value,findEdge.value,searchScope.value);
      const {counts,items,beforeSize,afterSize}=comparison;
      diffStatus.textContent=earlierDay.value+" ("+beforeSize+") → "+asOf.value+" ("+afterSize+") · "+
        (mode.value==="now"?"Current reviews":"Reviewed by each cutoff")+" · "+
        Object.entries(counts).map(([key,count])=>changeNames[key]+" "+count).join(" · ")+
        " · "+items.length+" matched";
      if(!items.length) return;
      const table=element("table",null,"terminal-table"),head=table.createTHead().insertRow();
      for(const title of ["Path status","Cited relationship","Earlier path","Later path","Explore"])
        head.append(element("th",title));
      const body=table.createTBody();
      for(const {edge,before,after,change} of items.slice(page*20,page*20+20)){
        const row=body.insertRow();
        row.insertCell().textContent=changeNames[change];
        const description=row.insertCell();
        description.append(element("p",label(edge.source)+" → "+label(edge.target)+" · "+edge.kind.replaceAll("_"," ")));
        citation(description,edge.evidence_label,edge.evidence_url);
        for(const route of [before,after]){
          const cell=row.insertCell();
          if(!route.length){cell.textContent="Outside view";continue;}
          const steps=element("details"),list=element("ol");
          steps.append(element("summary",route.length+" "+(route.length===1?"hop":"hops")),list);
          for(const step of route){
            const li=element("li",label(step.source)+" → "+label(step.target)+" · "+
              step.kind.replaceAll("_"," ")+" · Observed "+step.observed_at+" · Reviewed "+step.reviewed_at+" · ");
            citation(li,step.evidence_label,step.evidence_url);
            list.append(li);
          }
          cell.append(steps);
        }
        const explore=row.insertCell();
        for(const party of [edge.source,edge.target]){
          if(party.kind==="issuer" && party.cik!==visibleSettings.focal)
            action(explore,"Trace "+party.name,()=>focusIssuer(party.cik));
        }
      }
      const wrap=element("div",null,"tablewrap");
      wrap.style.overflow="auto";wrap.style.maxHeight="28rem";wrap.append(table);diffOutput.append(wrap);
      if(page>0) action(diffOutput,"Previous paths",()=>drawComparison(page-1));
      if((page+1)*20<items.length) action(diffOutput,"More paths",()=>drawComparison(page+1));
    }catch(error){diffOutput.replaceChildren();diffStatus.textContent=error.message;}
  }
  diffPanel.ontoggle=()=>drawComparison();
  diffControls.addEventListener("input",()=>drawComparison());
  function refreshNavigation() {
    back.disabled=!navigation.back;
    forward.disabled=!navigation.forward;
  }
  function recordNavigation() {
    try {
      settings();
      navigation.remember({focal:imported.focal,asOf:asOf.value,mode:mode.value,
        direction:direction.value,kind:kind.value,depth:depth.value});
    } catch { /* Incomplete date edits do not create history entries. */ }
    refreshNavigation();
  }
  function applyNavigation(delta) {
    const state=navigation.move(delta);
    if(!state) return;
    $("exposure-focal").value=state.focal;
    imported.focal=$("exposure-focal").value;
    asOf.value=state.asOf;
    mode.value=state.mode;
    direction.value=state.direction;
    kind.value=state.kind;
    depth.value=state.depth;
    resetSelection();
    refreshNavigation();
    renderGraph();
  }
  function resetSelection() {
    chosen=null;
    basisId=null;
    offset=0;
    search.value="";
  }
  function focusIssuer(cik) {
    const control=$("exposure-focal");
    control.value=cik;
    imported.focal=control.value;
    resetSelection();
    recordNavigation();
    renderGraph();
  }
  refreshNavigation();
  grid.addEventListener("input",()=>{recordNavigation();renderGraph();});
  function settings() {
    const now = Date.now();
    const end = Date.parse(day(asOf.value)) + 86400000 - 1;
    if (end - now >= 86400000) throw new Error("Choose a graph date no later than today.");
    const cutoff = Math.min(end,now);
    return {focal:imported.focal, cutoff, reviewedThrough:mode.value === "now" ? now : cutoff,
      direction:direction.value, depth:Number(depth.value), kind:kind.value};
  }
  // Preview entries are explicit, disposable copies of checked worksheet values.
  // Keep them out of the decision ledger, handoff and browser storage.
  const preview = element("details",null,"health-section");
  preview.id = "exposure-preview";
  filters.after(preview);
  const previewTitle = element("summary","Owner review preview · direct supply network and competitors");
  const toolbar = element("div",null,"terminal-actions");
  const date = field(toolbar,"Preview through UTC","date");
  const metric = field(toolbar,"Color and width",[["revenue","Focal revenue share"],
    ["procurement","Focal procurement share"],["none","Relationships only"]]);
  const basis = field(toolbar,"Comparable basis",[]);
  const view = element("div"), measures = new Map();
  view.style.overflowX="auto";
  let chosen, basisId, offset = 0;
  const finder = element("div",null,"terminal-actions");
  const search = field(finder,"Filter register","search",100);
  const sort = field(finder,"Order by",[["party","Counterparty"],["share","Largest share"],["recent","Latest observation"]]);
  const register = element("div"), tally = element("span");
  const prev = action(finder,"Previous",()=>{ offset-=10; drawPreview(); });
  const next = action(finder,"Next",()=>{ offset+=10; drawPreview(); });
  const exportPage=element("button","Export page citations","btn secondary");
  exportPage.type="button";
  finder.append(exportPage);
  exportPage.disabled=true;
  finder.append(tally);
  function clearShares() {
    measures.clear();
    basisId = null;
    worksheet.replaceChildren();
  }
  action(toolbar,"Clear shares",()=>{ clearShares(); drawPreview(); });
  preview.append(previewTitle,toolbar,view,finder,register);
  preview.ontoggle = () => {
    if (!preview.open) {
      clearShares();
      chosen = null;
      search.value = "";
    }
    worksheet.querySelector("[data-add-share]")?.remove();
    drawPreview();
  };
  date.oninput = () => { asOf.value=date.value; recordNavigation(); renderGraph(); };
  metric.oninput = () => { basisId=null; drawPreview(); };
  basis.oninput = () => { basisId=basis.selectedOptions[0]?.group; drawPreview(); };
  finder.oninput = () => { offset=0; drawPreview(); };
  for (const bar of [toolbar,finder]) {
    bar.style.cssText = "margin:6px 0;gap:10px;align-items:center";
    for (const label of bar.querySelectorAll("label"))
      label.style.cssText = "display:flex;gap:5px;align-items:center";
  }
  previewTitle.style.cssText = "padding:6px 8px;background:var(--toolbar);color:var(--chrome-text);font-weight:700";
  const utcDay = value => new Date(instant(value)).toISOString().slice(0,10);
  const partyName = node => node.kind==="issuer" ? node.name : node.legal_name;
  function block(parent,tag,text,style) {
    const node = element(tag,text);
    node.style.cssText = style;
    parent.append(node);
    return node;
  }
  function drawPreview() {
    view.replaceChildren();
    register.replaceChildren();
    exportPage.disabled=true;
    exportPage.onclick=null;
    basis.replaceChildren();
    finder.hidden = true;
    date.max = asOf.max;
    date.value = asOf.value;
    if (!preview.open) return;
    const edges = imported.edges.map(decisionFor).filter(Boolean);
    for (const [key,entry] of measures)
      if (!edges.includes(entry.decision) || entry.decision.decision!=="confirmed") measures.delete(key);
    let model,options;
    try {
      options={...settings(),depth:1};
      model=exposurePreview(edges,options,measures,metric.value,basisId);
    }
    catch (error) { view.textContent=error.message; return; }
    const {rows,groups,active} = model;
    basisId = active;
    for (const [key,v] of groups) {
      const option = new Option((basis.options.length+1)+" · "+v.start+" – "+v.end+" · "+v.currency);
      option.title = v.scope+" · "+v.basis+" · "+v.total+" · "+v.totalRef;
      option.group = key;
      basis.add(option);
      option.selected = key===active;
    }
    if (!groups.size) basis.add(new Option(metric.value==="none" ? "Unweighted" : "No comparable shares"));
    basis.disabled = groups.size<2;
    if (!rows.length) {
      view.append(element("p","Choose a focal issuer with a confirmed direct relationship for these dates and filters. No inferred links are shown."));
      return;
    }
    const selected = rows.find(r=>r.id===chosen) || rows[0];
    chosen = selected.id;
    function inspect(row) {
      chosen = row.id;
      drawPreview();
      view.querySelector("aside").focus({preventScroll:true});
    }
    const supplies = rows.filter(r=>r.lane==="Supplier");
    const customers = rows.filter(r=>r.lane==="Customer");
    const peers = rows.filter(r=>r.lane==="Competitor");
    const measured = rows.filter(r=>r.measure).length;
    const comparable = groups.get(active);
    const strip = "padding:4px 8px;background:var(--surface-2);font-weight:600;color:var(--label)";
    const border = "1px solid var(--border)";
    const synthetic = rows.some(r=>new URL(r.edge.evidence_url).hostname.endsWith(".invalid"));
    block(view,"div",(synthetic ? "SYNTHETIC DATA · " : "")+"Direct evidence · "+rows.length+" records · "+
      measured+" comparable shares · "+asOf.value+" UTC · "+mode.selectedOptions[0].textContent+
      " · "+direction.selectedOptions[0].textContent+" · "+kind.selectedOptions[0].textContent,strip);
    if (comparable) {
      const note = block(view,"div","Denominator · "+comparable.scope+" · "+comparable.basis+" · "+
        comparable.currency+" "+comparable.total+" · ","padding:4px 8px;overflow-wrap:anywhere");
      citation(note,comparable.totalRef+" · "+comparable.totalDate,comparable.totalUrl);
    }
    const layout = block(view,"div",null,"display:grid;min-width:730px;grid-template-columns:minmax(0,3fr) minmax(250px,1fr);gap:6px;margin-block:5px");
    const graph = block(layout,"div",null,"min-width:0;background:var(--bg);border:"+border+";padding:6px");
    const header = block(graph,"div",null,"display:flex;justify-content:space-between;gap:8px;padding:3px;color:var(--accent)");
    header.append(element("strong","Suppliers · "+supplies.length),element("strong","Customers · "+customers.length));
    const count = Math.min(5,Math.max(3,supplies.length,customers.length));
    const diagram = block(graph,"div",null,"position:relative;height:"+count*56+"px");
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 1000 1000");
    svg.setAttribute("preserveAspectRatio","none");
    svg.setAttribute("aria-hidden","true");
    svg.style.cssText = "position:absolute;width:100%;height:100%;inset:0";
    diagram.append(svg);
    function show(items) {
      const list = items.slice(0,5);
      if (items.includes(selected) && !list.includes(selected)) list[4] = selected;
      return list;
    }
    function counterparty(parent,row) {
      const b = action(parent,"",()=>inspect(row));
      b.setAttribute("aria-pressed",String(row===selected));
      b.title = label(row.party)+" · "+row.edge.evidence_label;
      const ratio = row.measure?.ratio;
      // Accent-soft follows the live theme. Keep even a full share legible against its ink.
      const steel = "color-mix(in srgb, var(--selected) 40%, var(--accent-soft))";
      const fill = ratio==null ? "var(--surface)" :
        "color-mix(in srgb, "+steel+" "+(ratio*100)+"%, var(--surface))";
      b.style.cssText = "display:flex;align-items:center;gap:5px;text-align:left;min-width:0;overflow:hidden;background:"+fill+
        ";color:var(--ink);border:"+(row===selected?"2px solid var(--focus)":border);
      const info = block(b,"span",null,"min-width:0;flex:1");
      const ellipsis = "display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
      block(info,"strong",partyName(row.party),ellipsis);
      block(info,"span",row.edge.kind.replaceAll("_"," ")+" · "+utcDay(row.edge.observed_at),ellipsis+";font-size:12px");
      return b;
    }
    function side(items,left) {
      const list = show(items);
      list.forEach((row,i)=>{
        const y = (i+.5)/list.length;
        const path = document.createElementNS(svg.namespaceURI,"path");
        const at = y*1000, port = 500+(y-.5)*300;
        path.setAttribute("d",left ? "M306 "+at+" C350 "+at+" 350 "+port+" 390 "+port :
          "M610 "+port+" C650 "+port+" 650 "+at+" 694 "+at);
        path.setAttribute("fill","none");
        path.setAttribute("vector-effect","non-scaling-stroke");
        path.setAttribute("stroke","var(--accent)");
        path.setAttribute("stroke-width",row.measure ? 1+5*row.measure.ratio : 1);
        if (!row.measure) path.setAttribute("stroke-dasharray","4 4");
        svg.append(path);
        const b = counterparty(diagram,row);
        Object.assign(b.style,{position:"absolute",top:y*100+"%",left:left?"0":"69.4%",width:"30.6%",
          transform:"translateY(-50%)",height:"47px"});
        const pct = element("strong",row.measure?.percent || "—");
        b.append(pct);
        const arrow = block(diagram,"span","▶","position:absolute;color:var(--accent);font-size:12px;transform:translate(-95%,-50%)");
        arrow.style.left = left?"39%":"69.4%";
        arrow.style.top = (left?port:at)/10+"%";
      });
    }
    side(supplies,true);
    side(customers,false);
    const center = block(diagram,"div",null,
      "position:absolute;top:50%;left:39%;width:22%;transform:translateY(-50%);padding:12px 4px;text-align:center;border:2px solid var(--focus);background:var(--surface);overflow-wrap:anywhere");
    block(center,"strong",partyName(selected.focal),
      "display:block;font-size:15px;max-height:72px;overflow:auto").title = label(selected.focal);
    block(center,"div","CIK "+imported.focal,"margin-top:5px;color:var(--accent)");
    if (peers.length) {
      block(graph,"div","Confirmed competitors · "+peers.length,strip);
      const lane = block(graph,"div",null,"display:grid;grid-template-columns:repeat("+Math.min(5,peers.length)+",minmax(0,1fr));gap:5px;margin-top:5px");
      lane.dataset.peers = "";
      for (const peer of show(peers)) counterparty(lane,peer);
    }
    const details = block(layout,"aside",null,"border:"+border+";padding:6px;overflow-wrap:anywhere");
    details.tabIndex = -1;
    const {edge,measure} = selected;
    block(details,"div",selected.lane+" · confirmed locally",strip);
    block(details,"p",label(edge.source)+" → "+label(edge.target),"font-weight:bold");
    details.append(element("p",edge.kind.replaceAll("_"," ")+" · observed "+utcDay(edge.observed_at)+" UTC"));
    citation(details,edge.evidence_label,edge.evidence_url);
    if(selected.party.kind==="issuer")
      action(details,"Focus "+selected.party.name,()=>focusIssuer(selected.party.cik));
    block(details,"p","Reviewed "+utcDay(edge.reviewed_at)+" UTC · "+edge.reviewer,"color:var(--muted)");
    if (measure) {
      const {v,percent} = measure;
      block(details,"div","Analyst calculation · "+percent,strip);
      details.append(element("p",v.start+" – "+v.end+" · "+v.scope),
        element("p",v.currency+" "+v.part+" / "+v.total+" · "+v.basis));
      citation(details,v.partRef+" · "+v.partDate,v.partUrl);
      details.append(element("br"));
      citation(details,v.totalRef+" · "+v.totalDate,v.totalUrl);
    } else details.append(element("p","No comparable share for this selection."));
    if (["Customer","Supplier"].includes(selected.lane))
      action(details,"Open share worksheet",()=>dependencyPanel(edge)).style.display="block";
    block(view,"p","Direct records only · up to five per lane. Select a register row to inspect the source. "+
      (comparable ? "Steel fill and line width increase with the selected share from 0 to 100%. " : "")+
      "Dashed line or — means no comparable measure. Ownership stays in the register. No totals or control inferred.","color:var(--muted)");
    finder.hidden = false;
    const needle = search.value.trim().toLowerCase();
    const list = rows.filter(r=>(label(r.party)+" "+r.lane+" "+r.edge.evidence_label).toLowerCase().includes(needle));
    list.sort((a,b)=>sort.value==="recent" ? instant(b.edge.observed_at)-instant(a.edge.observed_at) :
      sort.value==="share" ? (b.measure?.ratio??-1)-(a.measure?.ratio??-1) : partyName(a.party).localeCompare(partyName(b.party)));
    if (offset>=list.length) offset=0;
    prev.disabled = !offset;
    next.disabled = offset+10>=list.length;
    tally.textContent = list.length ? (offset+1)+"–"+Math.min(list.length,offset+10)+" of "+list.length : "No register matches";
    if (!list.length) return;
    const table = element("table",null,"terminal-table");
    register.style.overflow = "auto";
    register.append(table);
    const head = table.createTHead().insertRow();
    for (const title of ["Counterparty","Role","Relationship","Share","Evidence","Observed UTC","Source"])
      head.append(element("th",title));
    const body = table.createTBody();
    const page=list.slice(offset,offset+10);
    exportPage.disabled=page.some(r=>r.id.startsWith("extracted-v2:"));
    exportPage.onclick=()=>{
      try {
        if(page.some(r=>decisionFor(r.edge)!==r.edge)) {renderGraph();return;}
        const file=graphSelection(page.map(r=>r.edge),options);
        if(file && file.links.length===page.length)
          saveCitations(file,"yelsky-register-citations.json");
      } catch(error) {summary.textContent=error.message;}
    };
    for (const r of page) {
      const tr = body.insertRow();
      if (r===selected) tr.style.background="var(--surface-2)";
      action(tr.insertCell(),partyName(r.party),()=>inspect(r));
      for (const value of [r.lane,r.edge.kind.replaceAll("_"," "),r.measure?.percent || "—",
        r.measure?"Reviewed calculation":"Relationship only",utcDay(r.edge.observed_at)])
        tr.insertCell().textContent=value;
      citation(tr.insertCell(),"Open citation ↗",r.edge.evidence_url);
    }
  }

  const worksheet = element("section");
  worksheet.id = "exposure-dependency";
  $("exposure-graph").append(worksheet);
  function directReporter(node) {
    return node.kind==="issuer" && node.cik===imported.focal;
  }
  function dependencyPanel(edge) {
    const form = element("section");
    form.append(element("h3",label(edge.source) + " → " + label(edge.target)),
      element("p",edge.evidence_label),
      element("p",preview.open ?
        "Use the same period and whole currency units. A share added to the preview stays in this tab until you close the preview or clear shares." :
        "Enter both figures in whole currency units for the same reporting period. Private inputs last only until this view changes. No FX conversion, aggregation or graph weights.","val-note"));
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
        if (preview.open && directReporter(reporter)) {
          const add = action(result,"Add share to preview",()=>{
            const current = decisionFor(edge);
            if (!preview.open || !directReporter(reporter) || current?.decision!=="confirmed") return;
            const {cutoff,reviewedThrough} = settings();
            const at = Date.now();
            if (at>reviewedThrough && mode.value==="then" && asOf.value!==new Date(at).toISOString().slice(0,10)) {
              result.append(" Choose current reviews to include a calculation made today.");
              return;
            }
            const values = {...input,attest:true};
            dependency(current,values,cutoff,reviewedThrough);
            measures.set(edge.candidate_id,{decision:current,input:values,at});
            metric.value = input.metric;
            chosen = edge.candidate_id;
            basisId = comparisonKey(imported.focal,values);
            drawPreview();
            preview.scrollIntoView({block:"nearest"});
          });
          add.dataset.addShare = "";
        } else if (preview.open) result.append(" Only the focal issuer’s sales or purchases can be compared.");

      } catch (error) { result.textContent = error.message; }
    });
    action(form,"Clear worksheet",() => worksheet.replaceChildren());
    form.append(result);
    worksheet.replaceChildren(form);
    fields.metric.focus();
    form.scrollIntoView({block:"nearest"});
  }
  function renderGraph() {
    drawPreview();
    const host = $("exposure-edges"), section = $("exposure-graph");
    host.replaceChildren();
    worksheet.replaceChildren();
    section.hidden = true;
    visibleSettings=null;
    diffStatus.textContent="";diffOutput.replaceChildren();
    saveView.disabled = true;
    if (!imported.focal) { summary.textContent = "Choose a focal issuer to trace reviewed evidence."; return; }
    let paths;
    try {
      visibleSettings=settings();
      paths=snapshot(imported.edges.map(decisionFor).filter(Boolean),visibleSettings);
    }
    catch (error) { visibleSettings=null;summary.textContent = error.message; return; }
    drawComparison();
    summary.textContent = paths.size + " cited relationships · " + asOf.value +
      (mode.value === "now" ? " · Retrospective using current reviews" : " · Reviewed by cutoff");
    section.hidden = !paths.size;
    const restricted=[...paths.keys()].some(id=>id.startsWith("extracted-v2:"));
    saveView.disabled = !paths.size || restricted;
    if(restricted) summary.append(" · Use the review handoff for extracted records.");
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
      const tools = element("div",null,"terminal-actions");
      if (["supplies","manufactures_for"].includes(edge.kind))
        action(tools,"Review dependency",() => dependencyPanel(edge));
      for(const party of [edge.source,edge.target])
        if(party.kind==="issuer" && party.cik!==imported.focal)
          action(tools,"Focus "+party.name,()=>focusIssuer(party.cik));
      if(tools.childElementCount) box.append(tools);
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
  function resetRelationshipView() {
    imported.edges=[];
    imported.focal="";
    $("exposure-reviewer").value="";
    $("exposure-note").value="";
    $("exposure-attest").checked=false;
    renderFocals();
    renderCandidate();
  }
  $("exposure-import").addEventListener("change", async event => {
    const file = event.target.files?.[0]; if (!file) return;
    const generation=++queueGeneration;
    // Keep prior decisions and the handoff journal. While reading a new
    // file, no visible receipt or export should refer to the replaced queue.
    event.target.value="";
    resetRelationshipView();
    $("exposure-status").textContent="Reading relationship file…";
    try {
      if (file.size > MAX_BYTES) throw new Error("file_size_limit");
      const input=await file.text();
      if(generation!==queueGeneration) return;
      const {edges,ledger}=relationshipQueue(JSON.parse(input));
      // Confirmed fields in a candidate file never create a review.
      // A local decision, including rejection, takes precedence.
      if (ledger) {
        for (const edge of edges)
          if (reviewedDecision(edge) && !decisions.has(edge.candidate_id))
            decisions.set(edge.candidate_id, edge);
        persist();
      }
      imported.edges = edges;
      renderFocals(); renderCandidate();
      const confirmed=currentConfirmations().length;
      $("exposure-status").textContent = "Loaded " + imported.edges.length + " cited relationship candidates. " +
        confirmed + " confirmed for local graph review. Date and relationship filters apply.";
      updateButtons();
    } catch (error) {
      if(generation!==queueGeneration) return;
      resetRelationshipView();
      $("exposure-status").textContent = "Could not import relationship file. " +
        (error instanceof SyntaxError ? "Invalid JSON." : error.message);
    }
  });
  $("exposure-candidate").addEventListener("change", () => {
    worksheet.replaceChildren();
    renderEvidence();
  });
  $("exposure-focal").addEventListener("change",event=>focusIssuer(event.target.value));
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
    ++queueGeneration;
    decisions.clear();
    journal.length = 0; // Explicit clear discards the local handoff, not private history.
    try { localStorage.removeItem(KEY); } catch {}
    resetRelationshipView();
    $("exposure-status").textContent = "Imported relationship queue and browser decisions cleared.";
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
