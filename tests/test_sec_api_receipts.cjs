const {test}=require("node:test");
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const read=file=>fs.readFileSync("research/"+file+".js","utf8");
const {publishedSEC,annualRule}=vm.runInNewContext(read("terminal_shell")+";({publishedSEC,annualRule})");
const screen=vm.runInNewContext(read("market_questions")+";screenAnnualFilings",{publishedSEC,$:()=>({})});
const cutoff="2026-12-25",when="2026-06-30",start="2025-07-01";
const receipt={filed:"2026-07-29",accession:"0001193125-26-323660",tag:"RevenueFromContractWithCustomerExcludingAssessedTax"};
const row={ticker:"MSFT",cik:"0000789019",period_end:when,metrics:{revenue:331839000000,operating_income:155237000000},
  period_starts:{revenue:start,operating_income:start},evidence:{revenue:receipt,operating_income:{...receipt,tag:"OperatingIncomeLoss"}}};
const view=(...rows)=>({as_of:cutoff,sec_issuers:1,rows});
const annual=(...rows)=>publishedSEC(view(...rows)).annual("789019","revenue");
const withProof=fields=>({...row,evidence:{...row.evidence,revenue:{...receipt,...fields}}});
const question="Find companies with revenue at least $300 billion and operating income at least $150 billion";
const ratio=subject=>annualRule(publishedSEC(view(subject)),row.cik,"operating_income","revenue","at least",0.45);

test("the filing agent is separate, only issuer and receipt determine the SEC URL",()=>{
  const r=annual(withProof({cik:"789019",form:"10-K",start,end:when,taxonomy:"us-gaap",unit:"USD",
    url:"https://untrusted.invalid/",source:"private marker",value:331839000000}));
  assert.equal(r.index,"https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm");
  assert.equal(r.value,331839000000);
  assert.equal(r.start,start);
  assert.ok(!/untrusted|private marker/.test(JSON.stringify(r)));
  assert.equal(ratio(row).match,true);
  assert.equal(screen(view(row),question).results.length,1);
});
test("reject crossed tags, issuer, dates, basis, currency, units, malformed accessions and stale values",()=>{
  const corruptions=[
    {tag:"CashAndCashEquivalentsAtCarryingValue"},{tag:"not_public"},{tag:"__proto__"},
    {cik:"0000320193"},{cik:0},{cik:""},{form:"10-Q"},{taxonomy:"ifrs-full"},
    {unit:"shares"},{currency:"EUR"},{start:"2025-07-02"},{end:"2026-07-01"},{value:1},
    {filed:cutoff},{filed:"2026-06-31"},{filed:"2026-06-29"},{accession:"0000000000-26-000001"},
    {accession:"0001193125-26-000000"},{accession:"0001193125-26-323660?x=1"}
  ];
  for(const fields of corruptions) {
    const sample=withProof(fields);
    assert.equal(annual(sample),null,JSON.stringify(fields));
    assert.equal(ratio(sample).match,null);
    assert.equal(screen(view(sample),question).results.length,0);
  }
  assert.equal(annual({...row,period_starts:{}}),null);
  assert.equal(annual({...row,period_starts:{revenue:"2026-04-01"}}),null);
  assert.equal(annual({...row,period_starts:[]}),null);
});
test("CIK aliases agree or yield an explicit conflict in either order",()=>{
  const alias={...row,cik:"789019",ticker:"ALT"};
  assert.equal(annual(row,alias).value,row.metrics.revenue);
  assert.equal(publishedSEC(view(row,alias)).count,1);
  for(const other of [{...alias,metrics:{revenue:1}},{...alias,period_starts:{revenue:"2025-07-02"}},
    withProof({unit:"EUR"}),withProof({filed:"2026-07-30"}),{...alias,evidence:{}}]) {
    for(const all of [[row,other],[other,row]]) {
      assert.equal(annual(...all),null);
      assert.equal(publishedSEC(view(...all)).inspect(row.cik,"revenue").status,"conflict");
      assert.equal(screen(view(...all),question).conflicts,1);
    }
  }
});
test("rule and question cannot combine different flow durations or different filing editions",()=>{
  for(const variant of [{...row,period_starts:{revenue:start,operating_income:"2025-06-29"}},
      withProof({accession:"0001193125-26-123456"})]) {
    assert.equal(ratio(variant).ratio,null);
    assert.equal(screen(view(variant),question).results.length,0);
    assert.equal(screen(view(variant),question).conflicts,1);
  }
});
test("allowlisted taxonomy matches the annual statement reader without touching unrelated state",()=>{
  const names=JSON.parse(read("terminal").split("const issuerAccountTags=")[1].split(";")[0]);
  const balances=new Set(["assets","liabilities","equity","current_assets","current_liabilities","cash","retained_earnings"]);
  for(const metric of publishedSEC(view(row)).metrics) {
    for(const tag of names[metric]) {
      const r={...row,metrics:{[metric]:0},evidence:{[metric]:{...receipt,tag}},period_starts:balances.has(metric)?{}:{[metric]:start}};
      for(const k of ["news","price","model","user","private","draft"]) Object.defineProperty(r,k,{get(){throw Error(k);}});
      const api=publishedSEC(view(r));
      const got=api.annual(row.cik,metric);
      assert.equal(got.value,0);
      assert.equal(got.start,balances.has(metric)?null:start);
      if(balances.has(metric)) {
        r.evidence[metric].start=start;
        assert.equal(api.annual(row.cik,metric),null);
      }
    }
  }
});
test("legacy snapshots distinguish a reported figure from a period-comparable flow",()=>{
  const legacy={...row};
  delete legacy.period_starts;
  assert.equal(annual(legacy).start,null);
  assert.equal(ratio(legacy).match,null);
  assert.equal(publishedSEC(view(row)).inspect("789019","cash").status,"missing");
  assert.throws(()=>publishedSEC({sec_issuers:"true",rows:[row],as_of:cutoff}));
  assert.throws(()=>publishedSEC(view(row)).inspect("789019","__proto__"));
  assert.equal(publishedSEC(view({...row,metrics:{revenue:Infinity}})).annual(row.cik,"revenue"),null);
});
test("unusable identifiers have a separate exclusion count and cannot break healthy peers",()=>{
  const report=view(row,{},null,{...row,cik:"0"},{...row,cik:"789019 #"});
  const api=publishedSEC(report);
  assert.equal(api.count,1);
  assert.equal(api.invalidIdentifiers,4);
  const result=screen(report,question);
  assert.equal(result.invalidIdentifiers,4);
  assert.equal(result.results.length,1);
  const conflict=annualRule(publishedSEC(view(row,withProof({currency:"EUR"}))),row.cik,
    "revenue","operating_income","at least",1);
  assert.match(conflict.reason,/Conflicting/);
  assert.equal(conflict.states[0],"conflict");
  assert.equal(conflict.inputs[0],null);
});
