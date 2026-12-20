const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("research/terminal.js","utf8");
const make=(tag,text="")=>({tag,text,children:[],append(...args){this.children.push(...args);}});
const api=vm.runInNewContext(source+";({profile:issuerBusinessProfile,render:renderIssuerBusiness})",{interfaceNode:make});
const issuers=[
  ["0000789019","2026-07-29","0001193125-26-323660","msft-20260630.htm",3],
  ["0000320193","2026-11-03","0000320193-26-000026","aapl-20260926.htm",5],
  ["0001652044","2026-02-05","0001652044-26-000018","goog-20251231.htm",3],
  ["0001018724","2026-02-06","0001018724-26-000004","amzn-20251231.htm",3],
  ["0001045810","2026-02-25","0001045810-26-000021","nvda-20260125.htm",2],
  ["0000012927","2026-01-30","0001628280-26-004357","ba-20251231.htm",3],
  ["0001467858","2026-01-27","0001467858-26-000013","gm-20251231.htm",3],
];
for(const [cik,filed,accession,file,count] of issuers) {
  assert.equal(api.profile({cik},filed).annual,null);
  const after=new Date(Date.parse(filed)+86400000).toISOString().slice(0,10);
  const {annual}=api.profile({cik:Number(cik)},after);
  assert.equal(annual.filed,filed);
  assert.equal(annual.accession,accession);
  const root="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/";
  assert.equal(annual.index,root+accession+"-index.htm");
  assert.equal(annual.document,root+file);
  assert.equal(annual.segments.length,count);
  assert.ok(annual.business.length>60);
}
const msft={cik:"0000789019",ticker:"MSFT",exchange:"NASDAQ",name:"Microsoft"};
assert.equal(api.profile(msft,"2026-10-28").update,null);
const current=api.profile(msft,"2026-10-29");
assert.equal(current.update.index,
  "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm");
assert.equal(current.update.segments.join(" / "),"Agents and Infra / Devices and Consumer");
assert.equal(current.annual.segments[1],"Intelligent Cloud");
const amendment={form:"10-K/A",accession:"0000000001-26-000010",filing_date:"2026-09-21",report_date:"2026-06-30"};
const evidence={...msft,event_evidence:[null,amendment,amendment,
  {...amendment,filing_date:"2026-06-30",accession:"0000000001-26-000011"},
  {...amendment,cik:320193,accession:"0000000001-26-000012"},
  {...amendment,filing_date:"2026-10-29",accession:"0000000001-26-000013"},
  {...amendment,report_date:"2025-06-30",accession:"0000000001-26-000014"},
  {...amendment,accession:"invalid"}]};
assert.equal(api.profile(evidence,"2026-10-29").amendments.length,1);
assert.equal(api.profile(evidence,"2026-09-21").amendments.length,0);
for (const cik of ["",0,NaN,["789019"],"../789019","00000000000",null])
  assert.equal(api.profile({cik},"2026-11-17"),null);
for(const day of ["2026-11-31","invalid",null,["2026-11-17"]]) assert.equal(api.profile(msft,day),null);
const other={...msft,cik:"1",name:"Other"};
assert.equal(api.profile(other,"2026-11-17").annual,null);
assert.equal(api.profile(other,"2026-11-17").register,"https://www.sec.gov/edgar/browse/?CIK=0000000001&owner=exclude");
const host=make("section");
api.render(host,evidence,"2026-10-29");
const links=node=>node?.tag==="a"?[node]:(node?.children||[]).flatMap(links);
assert.equal(links(host).length,6);
for(const a of links(host)){
  assert.equal(a.target,"_blank");
  assert.equal(a.rel,"noopener noreferrer");
  assert.ok(a.href.startsWith("https://www.sec.gov/"));
}
host.children=[];
api.render(host,other,"2026-11-17");
assert.equal(links(host).length,1);
assert.doesNotMatch(JSON.stringify(host),/789019|Microsoft|436133/);
console.log("Issuer business disclosures, recast periods, index URLs, switch and amendment filtering passed.");
