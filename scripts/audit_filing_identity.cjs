// Pass a path to the retained SEC index-data directory. Never fetch a filing.
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),assert=require("node:assert/strict");
const js=fs.readFileSync("research/market_views.js","utf8");
const timeline=vm.runInNewContext(js.slice(js.indexOf("function filingTimeline("))+";filingTimeline");
const folder=process.argv[2];
const rows=fs.readdirSync(folder).filter(x=>/^chunk-.*\.json$/.test(x))
  .flatMap(x=>JSON.parse(fs.readFileSync(path.join(folder,x))).rows);
assert.equal(rows.length,5807);
const subject=rows.find(r=>r.cik==="0000789019" && r.ticker==="MSFT");
const filing=subject.event_evidence.find(e=>e.accession==="0001193125-26-492053");
assert.equal(filing.filing_date,"2026-12-09");
const control="https://www.sec.gov/Archives/edgar/data/789019/000119312526492053/0001193125-26-492053-index.htm";
const view=(patch,day="2026-12-10")=>timeline([{...subject,event_evidence:[{...filing,...patch}]}],day);
const whole=timeline(rows,"2026-12-31");
const fail=[],negative=[...["0000320193",[],[789019],{},false,0,-1,1.5,"1e3","",null," 789019","00000789019"]
  .map(cik=>({cik})),...["0000000000-26-492053","0001193125-26-000000","../bad",null].map(accession=>({accession}))];
for(const [i,patch] of negative.entries()){
  const r=view(patch);if(r.ordered.length||r.rejected!==1)fail.push(i);
}
for(const patch of [{},{cik:789019},{cik:"789019"},{cik:"0000789019"},{url:"https://example.invalid"}])
  assert.equal(view(patch).ordered[0].url,control);
assert.equal(view({},filing.filing_date).ordered.length,0);
assert.equal(view({cik:"0000320193"},filing.filing_date).rejected,0);
console.log(JSON.stringify({held:negative.length-fail.length,fail,positive:5,cutoffs:2,
  archive:{rows:rows.length,events:whole.ordered.length,rejected:whole.rejected,conflicts:whole.conflicts}}));
if(fail.length)process.exitCode=1;
