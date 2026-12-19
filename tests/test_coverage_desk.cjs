const fs=require("node:fs"), assert=require("node:assert/strict"), vm=require("node:vm");
const test=require("node:test");
const src=file=>fs.readFileSync("research/"+file+".js","utf8");
const desk=src("desk");
const {deskCoverage:review,issuerAccountTags}=vm.runInNewContext(
  ["valuation","terminal","fmp_research"].map(src).join("\n")+"\n"+
  desk.slice(desk.indexOf("function deskCoverage("))+";({deskCoverage,issuerAccountTags})",{TextEncoder});
const date="2026-12-19";
const proof={filed:"2026-03-10",accession:"0001234567-26-000123"};
const row={ticker:"TEST",cik:"0000000001",period_end:"2025-12-31",
  metrics:{operating_cash:15,capex:5,free_cash_flow:10},
  evidence:{operating_cash:{...proof,tag:issuerAccountTags.operating_cash[0]},
    capex:{...proof,tag:issuerAccountTags.capex[0]}},note:"PRIVATE"};
const snapshot={sec_issuers:1,snapshot_id:"example",as_of:date};
const run=(rows=[row],key="free_cash_flow",before=date)=>review({...snapshot,rows},key,before);
const check=(metrics={},change={})=>run([{...row,metrics:{...row.metrics,...metrics},
  evidence:{...row.evidence,capex:{...row.evidence.capex,...change}}}]).rows[0];

test("count CIKs once, quarantine conflicts and never include private fields",()=>{
  const result=run([row,{...row,ticker:"ALT"},{...row,cik:"0000000000"}]);
  assert.equal(result.rows.length,1);
  assert.equal(result.covered,1);
  assert.equal(result.invalidIds,1);
  assert.equal(result.rows[0].tickers,"ALT, TEST");
  assert.equal(result.rows[0].status,"Current");
  assert.equal(result.rows[0].receipts.length,2);
  assert.equal(result.rows[0].receipts[0].url,"https://www.sec.gov/Archives/edgar/data/1/000123456726000123/0001234567-26-000123-index.htm");
  assert(!JSON.stringify(result).includes("PRIVATE"));
  const conflict=run([row,{...row,metrics:{...row.metrics,capex:10,free_cash_flow:5}}]);
  assert.equal(conflict.covered,0);
  assert.equal(conflict.rows[0].status,"Listing conflict");
  assert.equal(conflict.rows[0].receipts.length,0);
});

test("preserve signed outflows but exclude them and inconsistent derivations from FCF",()=>{
  const negative=check({capex:-5,free_cash_flow:20});
  assert.equal(negative.status,"Signed payment");
  assert.equal(negative.receipts[1].value,-5);
  assert.equal(negative.value,undefined);
  assert.equal(check({capex:0,free_cash_flow:15}).value,15);
  assert.equal(check({operating_cash:5,free_cash_flow:0}).value,0);
  assert.equal(check({operating_cash:-2,free_cash_flow:-7}).value,-7);
  assert.equal(check({free_cash_flow:30}).status,"FCF mismatch");
  assert.equal(check({},{accession:"0001234567-26-000124"}).status,"Different filings");
  assert.equal(run([{...row,metrics:{capex:-5}}],"capex").rows[0].value,-5);
});

test("validate filed-before, freshness boundary, source and measure",()=>{
  const early=run([row],"capex",proof.filed).rows[0];
  assert.equal(early.status,"Outside cutoff");
  assert(!JSON.stringify(early).includes(proof.accession));
  assert.equal(run([row],"capex","2026-03-11").covered,1);
  assert.throws(()=>run([row],"capex","2027-01-01"));
  assert.throws(()=>run([row],"capex","2026-02-29"));
  assert.throws(()=>run([row],"private"));
  const age=n=>new Date(Date.parse(date)-n*86400000).toISOString().slice(0,10);
  assert.equal(run([{...row,period_end:age(540)}]).rows[0].status,"Current");
  assert.equal(run([{...row,period_end:age(541)}]).rows[0].status,"Older than 540 days");
  for (const patch of [{source_url:"https://example.invalid"},{unit:"EUR"},{tag:"Revenues"},{form:"10-Q"},
    {accession:"not an accession"},{cik:"0000000999"},{end:"2025-12-30"},{taxonomy:"dei"}])
    assert.equal(check({},patch).status,"Invalid receipt");
  assert.equal(check({capex:Infinity}).status,"Invalid value");
  assert.equal(check({},{filed:"2025-12-30"}).status,"Invalid dates");
  assert.equal(run([row],"assets").rows[0].status,"Absent");
  assert.equal(run([{...row,evidence:{}}],"capex").rows[0].status,"Missing receipt");
  for(const key of Object.keys(issuerAccountTags))
    assert.equal(run([row],key).rows.length,1);
});
