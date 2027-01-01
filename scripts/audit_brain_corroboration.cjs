// Local-only usage: node scripts/audit_brain_corroboration.cjs /path/to/retained/SEC/site
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=f=>fs.readFileSync("research/"+f+".js","utf8");
const term=src("terminal"),brain=src("brain"),desk=src("desk");
const api=vm.runInNewContext([
  term.slice(0,term.indexOf("function withoutConflictingYear(")),
  term.slice(term.indexOf("function filedRecords("),term.indexOf("function mountIssuerRelationships(")),
  term.slice(term.indexOf("const issuerAccountTags="),term.indexOf("function issuerAccounts(")),
  desk.slice(desk.indexOf("function digitalMarketReview("),desk.indexOf("function mountDigitalMarketDashboard(")),
  src("fmp_research"),src("terminal_shell"),src("indicators"),
  brain.slice(brain.indexOf("function validBrainReviewDate("),brain.indexOf("function initBrainSearchScope(")),
  "({run:runBrainTool,parse:brainToolRequest})"
].join("\n"));
const folder=process.argv[2],root=path.join(folder,"index-data");
const source=JSON.parse(fs.readFileSync(path.join(folder,"refresh.json")));
assert.equal(source.snapshot_id,"0e7ca77d0a48fdbe0ce7828f77011b116632c1de150076119aa0b0bf0b57ae16");
const rows=fs.readdirSync(root).filter(f=>/^chunk-.*\.json$/.test(f))
  .flatMap(f=>JSON.parse(fs.readFileSync(path.join(root,f))).rows).filter(x=>["MSFT","AAPL"].includes(x.ticker));
assert.equal(rows.length,2);
const failures=[];let count=0;
for(const r of rows){
  const history=JSON.parse(fs.readFileSync(path.join(folder,"index-financials",r.cik+".json")));
  for(const [field,alias] of Object.entries({revenue:"sales",net_income:"net income",capex:"capex",cost_of_revenue:"cost of sales"})){
    const request=api.parse("Search "+r.ticker+" "+alias,source.as_of,null);
    const expected=history.history[0].values[field];
    assert.ok(Number.isFinite(expected));
    assert.equal(expected,r.metrics[field]);
    function probe(name,edit,match=false){
      const row=structuredClone(r),packet=structuredClone(history),year=packet.history[0];
      edit(row,packet,year);
      const view={snapshot_id:source.snapshot_id,as_of:source.as_of,rows:[row],sec_issuers:true};
      const out=api.run(view,request,name==="absent"?null:new Map([[r.cik,packet]]));
      const hits=out.facts;
      const ok=match?hits.length===1 && hits[0].citation.section===r.evidence[field].tag &&
        hits[0].text.endsWith("USD "+expected.toLocaleString("en-US")):!hits.length;
      count++; if(!ok)failures.push([r.ticker,field,name]);
    }
    probe("control",()=>{},true);
    probe("absent",()=>{});
    probe("altered",x=>x.metrics[field]++);
    probe("duplicate",(x,p,y)=>p.history.push(y));
    probe("foreign",(x,p)=>p.cik="0000000001");
    probe("foreign evidence",(x,p,y)=>y.evidence[field].cik="0000000001");
    probe("vintage",(x,p)=>p.snapshot_id="different");
    probe("date",(x,p)=>p.as_of="2025-01-01");
    probe("accession",(x,p,y)=>y.evidence[field].accession="0000000001-26-000003");
    probe("amount",(x,p,y)=>y.values[field]++);
    probe("currency",(x,p,y)=>y.evidence[field].currency="EUR");
    for(const [key,v] of Object.entries({key:"other",period_end:"2022-01-01",taxonomy:"ifrs",
        basis:"quarterly",source_url:"https://example.invalid/",ticker:"OTHER",symbol:"OTHER",
        start:"2025-02-30",unit:"shares",form:"10-Q"}))
      probe("contrary "+key,(x,p,y)=>y.evidence[field][key]=v);
    probe("packet currency",(x,p)=>p.currency="EUR");
    probe("year currency",(x,p,y)=>y.currency="EUR");
    probe("packet ticker",(x,p)=>p.ticker="OTHER");
    probe("sibling",(x,p,y)=>y.values[field==="capex"?"revenue":"capex"]++,true);
  }
}
console.log(JSON.stringify({count,failures}));if(failures.length)process.exitCode=1;
