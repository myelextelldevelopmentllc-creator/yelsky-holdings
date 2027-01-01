// Usage: node scripts/audit_brain_sales.cjs path/to/retained-report.json
// Public snapshot data only. No external service or saved search state.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=f=>fs.readFileSync("research/"+f+".js","utf8");
const brain=source("brain"),terminal=source("terminal"),desk=source("desk");
const {retrieve,corpus}=vm.runInNewContext([
  terminal.slice(terminal.indexOf("function filedRecords("),terminal.indexOf("function mountIssuerRelationships(")),
  terminal.slice(terminal.indexOf("const issuerAccountTags="),terminal.indexOf("function issuerAccounts(")),
  desk.slice(desk.indexOf("function digitalMarketReview("),desk.indexOf("function mountDigitalMarketDashboard(")),
  source("fmp_research"),
  brain.slice(brain.indexOf("function validBrainReviewDate("),brain.indexOf("function initBrainSearchScope(")),
  "({retrieve:brainConceptRetrieve,corpus:brainFiledEvidence})",
].join("\n"));
const data=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
assert.equal(data.snapshot_id,"0e7ca77d0a48fdbe0ce7828f77011b116632c1de150076119aa0b0bf0b57ae16");
const seen=[],failed=[];
for(const ticker of ["AAPL","MSFT"]){
  const issuer=data.rows.find(r=>r.ticker===ticker);
  const check=(question,source,before,field)=>{
    const passages=corpus(source,null,question,before);
    const answers=retrieve(question,passages,before);
    const valid=field?answers.length===1 && answers[0].passage.section===issuer.evidence[field].tag &&
      answers[0].passage.document_id===issuer.evidence[field].accession &&
      answers[0].passage.text.endsWith("USD "+issuer.metrics[field].toLocaleString("en-US")):!answers.length;
    seen.push({question,before,field,actual:answers.map(a=>a.passage.section)});
    if(!valid) failed.push(seen.length);
  };
  for(const [field,aliases] of Object.entries({revenue:["sales","revenue","revenues","top line","topline"],
      cost_of_revenue:["cost of revenue","cost of sales","cost of goods sold","COGS"],net_income:["net profit"]})){
    for(const alias of aliases){
      const query=ticker+" "+alias;
      check(query,data,data.as_of,field);
      check(query,data,issuer.evidence[field].filed,null);
      const copy=structuredClone(data);
      for(const row of copy.rows.filter(r=>r.cik===issuer.cik)){
        delete row.metrics[field];
        delete row.evidence[field];
      }
      check(query,copy,data.as_of,null);
    }
  }
}
console.log(JSON.stringify({snapshot:data.snapshot_id,count:seen.length,failed,seen}));
if(failed.length)process.exitCode=1;
