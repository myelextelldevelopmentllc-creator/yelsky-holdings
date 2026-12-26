const {test}=require("node:test");
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {read,output}=vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+
  ";({read:annualSalesEditions,output:annualSalesExport})",{TextEncoder});
const before="2026-12-25",through="2026-12-24",nok="0000924613",ms="0000789019",sap="0001000184";
const rows=(options={},end=through)=>Array.from(read(before,end,options));
test("one immutable observation per issuer, disclosure and annual column",()=>{
  const r=rows();
  assert.equal(r.length,15);
  assert.equal(new Set(r.map(x=>x.accession+x.end)).size,15);
  assert.equal(new Set(r.map(x=>x.accession)).size,5);
  assert.equal(rows({latest:true}).length,11);
  for(const x of r) {
    const base="https://www.sec.gov/Archives/edgar/data/"+Number(x.cik)+"/"+x.accession.replaceAll("-","")+"/";
    assert.equal(x.index,base+x.accession+"-index.htm");
    assert.ok(x.source.startsWith(base));
    assert.equal(x.statement,base+(x.cik===nok?"R3.htm":"R2.htm"));
    assert.equal(x.filed,x.accepted.slice(0,10));
    assert.equal(x.unit,"millions");
  }
  r[0].amount=-1;
  assert.equal(rows()[0].amount,331839);
});
test("Nokia keeps originally reported and re-presented sales separate, including unchanged comparatives",()=>{
  const at=(day)=>rows({cik:nok,latest:true},day).find(x=>x.period===2023);
  assert.equal(at("2024-02-28"),undefined);
  const first=at("2024-02-29");
  assert.deepEqual([first.amount,first.change,first.prior,first.priorAccession],[22258,null,null,null]);
  assert.equal(at("2025-03-12").accession,first.accession);
  const next=at("2025-03-13");
  assert.deepEqual([next.amount,next.change,next.prior,next.priorAccession],[21138,-1120,22258,"0000924613-24-000013"]);
  const repeated=at("2026-03-05");
  assert.deepEqual([repeated.amount,repeated.change,repeated.priorAccession],[21138,0,"0000924613-25-000008"]);
  assert.equal(rows({cik:nok}).find(x=>x.period===2022 && x.edition===2024).change,-1150);
  assert.ok(rows({cik:nok}).every(x=>x.tag==="ifrs-full:RevenueFromContractsWithCustomers"));
});
test("filing and known dates are independent, including the exclusive snapshot cutoff",()=>{
  assert.equal(rows({cik:ms},"2026-07-28").length,0);
  assert.equal(rows({cik:ms},"2026-07-29").length,3);
  assert.equal(read("2026-07-29","2026-07-28",{cik:ms}).length,0);
  assert.equal(rows({knownThrough:"2026-12-25"}).length,0);
  assert.equal(rows({knownThrough:"2026-12-26"},"2025-03-13").length,6);
  for(const d of ["2026-02-29","",null,before,"2026-12-31"]) assert.throws(()=>read(before,d));
  for(const x of [{cik:"789019"},{cik:"other"},{knownThrough:"2026-04-31"},{latest:"true"}])
    assert.throws(()=>rows(x));
});
test("original currency, concept and fiscal-year boundaries differ",()=>{
  const m=rows({cik:ms}),s=rows({cik:sap});
  assert.deepEqual(m.map(x=>x.amount),[331839,281724,245122]);
  assert.deepEqual(s.map(x=>x.amount),[36800,34176,31207]);
  assert.deepEqual([m[0].start,m[0].end,m[0].currency,m[0].standard,m[0].accepted],
    ["2025-07-01","2026-06-30","USD","US GAAP","2026-07-29T16:08:01-04:00"]);
  assert.deepEqual([s[0].start,s[0].end,s[0].currency,s[0].standard,s[0].tag],
    ["2025-01-01","2025-12-31","EUR","IFRS","ifrs-full:Revenue"]);
  assert.equal(s[0].source,"https://www.sec.gov/Archives/edgar/data/1000184/000110465926020058/sap-20251231x20f.htm");
  assert.equal(s[0].prior,null);
});
test("export is the exact filtered statement selection with cutoffs and both receipts",()=>{
  const r=rows({cik:nok},"2025-03-13");
  const out=output(r,before,"2025-03-13",null);
  assert.equal(out.length,7);
  assert.ok(out.every(row=>row.length===27));
  const change=out.find(row=>row[14]===-1120);
  assert.equal(change[10],21138);
  assert.equal(change[15],"0000924613-24-000013");
  assert.equal(change[19],"0000924613-25-000008");
  assert.deepEqual(Array.from(change.slice(-4)),[before,"2025-03-13",null,"annual-sales-review-v1"]);
});
