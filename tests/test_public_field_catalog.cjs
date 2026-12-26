// No requests. Full-report financial checks are in browser_public_field_catalog.py.
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const {publishedSEC,publicFieldResults,publishedDirectory,fieldExport}=vm.runInNewContext(
  fs.readFileSync("research/terminal_shell.js","utf8")+";({publishedSEC,publicFieldResults,publishedDirectory,fieldExport})");
const cutoff="2026-12-25";
const book=(...rows)=>publishedSEC({sec_issuers:true,as_of:cutoff,rows});
const apple={
  cik:"320193",period_end:"2026-09-26",metrics:{revenue:478834000000,cash:36305000000,private:"hidden"},
  evidence:{revenue:{tag:"RevenueFromContractWithCustomerExcludingAssessedTax",filed:"2026-11-03",
    accession:"0000320193-26-000026",start:"2025-09-28",form:"10-K"},
    cash:{tag:"CashAndCashEquivalentsAtCarryingValue",filed:"2026-11-03",accession:"0000320193-26-000026"}},
  notes:"private note",market_price:{close:8765},name:"=hidden"
};
const ms={cik:"0000789019",period_end:"2026-06-30",metrics:{revenue:331839000000},
  evidence:{revenue:{tag:"RevenueFromContractWithCustomerExcludingAssessedTax",filed:"2026-07-29",
    accession:"0001193125-26-323660"}}};
const api=book(apple,ms);
const context={fields:value=>publicFieldResults(api,value)};
test("fifteen detached descriptors share the SEC tag and unit allowlist",()=>{
  assert.equal(api.metrics.length,15);
  const names=new Set();
  for(const metric of api.metrics) {
    const f=api.describe(metric);
    assert.equal(f.id,"sec.annual."+metric);
    assert.ok(f.definition && f.access && f.aliases.length && f.tags.length);
    assert.equal(f.taxonomy,"us-gaap");
    assert.equal(f.unit,"USD");
    assert.equal(f.scale,1);
    assert.equal(f.type,"number");
    assert.ok(!names.has(f.name));
    names.add(f.name);
    for(const query of [f.id,metric,f.name,...f.tags,...f.aliases]) {
      const result=publishedDirectory("FLDS "+query,context);
      assert.equal(result.count,1,query);
      assert.equal(result.rows[0].metric,metric);
    }
    const initial=f.tags[0];
    f.tags.splice(0);f.aliases.push("hidden");f.id="bad";
    assert.equal(api.describe(metric).tags[0],initial);
    assert.ok(!JSON.stringify(api.describe(metric)).includes("hidden"));
  }
  assert.equal(api.inspect("320193","revenue").fact.value,478834000000);
  for(const key of ["private","close","raw","__proto__","toString",["revenue"],undefined]) {
    assert.throws(()=>api.describe(key));
    assert.throws(()=>api.coverage(key));
    assert.throws(()=>fieldExport(api,apple.cik,key,cutoff));
  }
});
test("field search is distinct from legacy ticker, Equity and annual functions",()=>{
  assert.equal(publishedDirectory("FLDS",context).count,15);
  assert.equal(publishedDirectory("flds assets current",context).rows[0].metric,"current_assets");
  for(const input of ["FLDS US EQUITY","FLDS FA","FLDS GP","FLDS@venue","MSFT FA","fields company"])
    assert.equal(publishedDirectory(input,context),null);
  assert.equal(publishedDirectory("FLDS cash",context).rows[0].metric,"cash");
  assert.equal(publishedDirectory("FLDS current",context).count,2);
  assert.equal(publishedDirectory("FLDS private",context).count,0);
  assert.equal(publishedDirectory("FLDS <svg>",context).count,0);
  assert.throws(()=>publishedDirectory("FLDS",context,-1));
});
test("deduplicate listings, reconcile amounts and retain exact date bounds",()=>{
  const mixed=book(ms,apple,structuredClone(apple),{cik:"1"},{...structuredClone(ms),cik:"2",
    metrics:{revenue:Infinity}},{...ms,cik:"3"},{...ms,cik:"3",metrics:{revenue:123}},{cik:"!"});
  const c=mixed.coverage("revenue");
  assert.deepEqual({...c.counts},{available:2,missing:1,invalid:1,conflict:1,outside:0});
  assert.equal(c.total,5);
  assert.equal(c.invalidIdentifiers,1);
  assert.equal(c.unknownStarts,1);
  assert.equal(c.firstEnd,"2026-06-30");
  assert.equal(c.lastEnd,"2026-09-26");
  c.counts.available=42;
  assert.equal(mixed.coverage("revenue").counts.available,2);
  const historic=mixed.coverage("revenue","2026-11-03");
  assert.equal(historic.counts.outside,1);
  assert.equal(historic.lastEnd,"2026-06-30");
  assert.equal(mixed.inspectAt(apple.cik,"revenue","2026-11-03").status,"outside");
  assert.equal(mixed.inspectAt(apple.cik,"revenue","2026-11-04").status,"available");
  assert.equal(mixed.coverage("cash","2026-11-03").firstEnd,null);
  assert.equal(mixed.coverage("cash").unknownStarts,0);
  for(const date of ["2026-12-26","2026-02-30","2026-12-1","20260729",null,false,[]]) {
    assert.throws(()=>mixed.coverage("revenue",date));
    assert.throws(()=>mixed.inspectAt(ms.cik,"cash",date));
  }
});
test("reported zero and negative amounts survive. Unsafe or mismatched rows never export",()=>{
  for(const value of [0,-123456]) {
    const local=book({...ms,metrics:{revenue:value}});
    assert.equal(local.coverage("revenue").counts.available,1);
    assert.equal(fieldExport(local,ms.cik,"revenue",cutoff)[1][3],value);
  }
  for(const patch of [{unit:"shares"},{currency:"EUR"},{cik:320193},{taxonomy:"ifrs-full"},
    {form:"10-Q"},{value:0},{accession:"not a receipt"},{filed:cutoff},{start:"2026-06-01"}]) {
    const changed=book({...ms,evidence:{revenue:{...ms.evidence.revenue,...patch}}});
    assert.equal(fieldExport(changed,ms.cik,"revenue",cutoff),null);
  }
  assert.equal(fieldExport(book({...ms,metrics:{revenue:2**53}}),ms.cik,"revenue",cutoff),null);
  assert.equal(fieldExport(api,ms.cik,"revenue","2026-07-29"),null);
  assert.equal(fieldExport(api,ms.cik,"cash",cutoff),null);
  assert.equal(fieldExport(book(ms,{...ms,metrics:{}}),ms.cik,"revenue",cutoff),null);
});
test("export includes only allowlisted fields with the original receipt and CIK",()=>{
  const rows=fieldExport(api,apple.cik,"revenue","2026-11-04");
  const r=Object.fromEntries(rows[0].map((key,i)=>[key,rows[1][i]]));
  assert.equal(rows[0].length,rows[1].length);
  assert.equal(r.Issuer,"CIK 0000320193");
  assert.equal(r.Value,478834000000);
  assert.equal(r.Start,"2025-09-28");
  assert.equal(r["Period end"],"2026-09-26");
  assert.equal(r.Filed,"2026-11-03");
  assert.equal(r["Before (exclusive)"],"2026-11-04");
  assert.equal(r["Snapshot before (exclusive)"],cutoff);
  assert.equal(r["Filing index"],"https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm");
  assert.doesNotMatch(JSON.stringify(rows),/hidden|private note|8765/);
  assert.equal(fieldExport(api,ms.cik,"revenue",cutoff)[1][8],null);
});
