const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=f=>fs.readFileSync("research/"+f,"utf8");
const brain=source("brain.js"),terminal=source("terminal.js"),desk=source("desk.js");
const {retrieve,corpus,cite}=vm.runInNewContext([
  terminal.slice(terminal.indexOf("function filedRecords("),terminal.indexOf("function mountIssuerRelationships(")),
  terminal.slice(terminal.indexOf("const issuerAccountTags="),terminal.indexOf("function issuerAccounts(")),
  desk.slice(desk.indexOf("function digitalMarketReview("),desk.indexOf("function mountDigitalMarketDashboard(")),
  source("fmp_research.js"),
  brain.slice(brain.indexOf("function validBrainReviewDate("),brain.indexOf("function initBrainSearchScope(")),
  "({retrieve:brainConceptRetrieve,corpus:brainFiledEvidence,cite:brainCitation})",
].join("\n"));
const before="2026-12-20";
const snapshot={sec_issuers:true,as_of:before,rows:[],
  issuer_relationships:JSON.parse(source("issuer_relationships.json")),
  digital_asset_filings:JSON.parse(source("digital_asset_filings.json"))};
const run=(q,day=before)=>retrieve(q,corpus(snapshot,null,q,day),day);
const both=run("Who competes with PepsiCo?");
assert.equal(both.length,2);
assert.equal(both[0].date,"2026-02-20");
assert.match(both[0].passage.source_path,/ko-20251231.htm$/);
assert.match(both[1].passage.index,/0000077476-26-000007-index.htm$/);
assert.equal(run("PepsiCo rivals","2026-02-20").length,1);
assert.equal(run("PepsiCo rivals","2026-02-03").length,0);
assert.equal(run("Which accounting firm did Groupon hire?").length,1);
assert.equal(run("Groupon accounting firm hired")[0].passage.document_id,"0001490281-17-000081");
assert.match(run("Groupon auditor dismissed")[0].passage.text,/Ernst & Young/);
assert.equal(run("Prologis joint ventures").length,10);
assert.equal(run("Prologis joint ventures","2026-02-13").length,0);
assert.equal(run("Prologis subsidiary Liberty").length,6);
assert.equal(run("BTC holdings").length,3);
assert.equal(run("Strategy bitcoin holdings","2026-08-03").length,1);
assert.equal(run("Coca-Cola solar production").length,0);
assert.equal(run("Prologis China AMC 2024").length,0);
assert.equal(run("Bitcoin guidance").length,0);
assert.throws(()=>corpus(snapshot,null,"debt","2026-12-21"));
assert.throws(()=>corpus({...snapshot,issuer_relationships:[{}]},null,"cash",before));
const dated={text:"The company recorded capital expenditures and net income.",
  title:"Capital needs",source_path:"library/example.pdf",publication_date:"2025-03-01",
  document_id:"doc-a",chunk_id:"doc-a:1",page:8};
const year={...dated,publication_date:undefined,publication_year:2025,document_id:"doc-b",chunk_id:"doc-b:1"};
const passages=[dated,year];
const hits=retrieve("capex",passages,before);
assert.equal(hits.length,2);
assert.equal(hits[0].passage.document_id,"doc-b");
assert.equal(hits[0].matches[0],"capex → capital expenditures");
assert.match(cite(hits[1].passage),/p. 8 .*library\/example.pdf .*doc-a:1/);
assert.equal(retrieve("net earnings",passages,"2025-12-31").length,1);
assert.equal(retrieve("net profit",passages,"2025-03-01").length,0);
assert.equal(retrieve("capex",passages,before,"doc-b").length,1);
assert.equal(retrieve("capex",passages,before,"doc-c").length,0);
for(const q of ["net margin","revenue","operating income","profit","capitalization","share price",
  "the what is","where","",null,"profit".repeat(60)]) assert.equal(retrieve(q,passages,before).length,0);
for(const changes of [{source_path:" "},{chunk_id:""},{title:null},{text:null},{document_id:""},
  {publication_year:2024},{publication_date:null},{publication_date:"2024-02-31"},
  {publication_date:"2024-01-01 junk"},{version_sha256:123}])
  assert.equal(retrieve("capex",[{...dated,...changes}],before).length,0);
assert.equal(retrieve("capex",[dated,dated],before).length,0);
assert.equal(retrieve("capex",passages,"2026-02-30").length,0);
const sample={ticker:"XYZ",cik:"0000789019",name:"Test company",period_end:"2026-06-30",
  metrics:{revenue:123},evidence:{revenue:{tag:"Revenues",filed:"2026-07-29",accession:"0001193125-26-323660"}}};
const report={...snapshot,rows:[sample]};
const query="How much were XYZ sales?";
const [hit]=retrieve(query,corpus(report,null,query,before),before);
assert.match(hit.passage.source_path,/789019\/000119312526323660\/0001193125-26-323660-index.htm$/);
assert.match(hit.passage.text,/revenue · USD 123/);
assert.equal(retrieve(query,corpus(report,null,query,"2026-07-29"),before).length,0);
assert.equal(retrieve("sales",corpus(report,null,"sales",before),before).length,0);
assert.equal(retrieve("sales",corpus(report,sample,"sales",before),before).length,1);
sample.evidence.revenue.tag="Assets";
assert.throws(()=>corpus(report,sample,"sales",before));

assert.match(cite(dated),/2025-03-01/);
assert.match(cite(year),/2025 · doc-b:1/);
assert.match(cite({...dated,publication_date:undefined}),/Undated/);
assert.notEqual(cite({...dated,version_sha256:"a".repeat(64)}),cite({...dated,version_sha256:"b".repeat(64)}));
