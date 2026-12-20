const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const report={as_of:"2026-10-29",sec_issuers:1};
const bridge=vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+";quarterlyShareBridge",{report});
const q={status:"available",form:"10-Q",filed:"2026-10-28",period_end:"2026-09-30",accession:"0001193125-26-436133"};
const a={filed:q.filed,accession:q.accession,unit:"shares",basis:"three_months",start:"2026-07-01",end:q.period_end,
  key:"basic_weighted_average_shares",tag:"WeightedAverageNumberOfSharesOutstandingBasic",value:7426000000};
const b={...a,key:"diluted_weighted_average_shares",tag:"WeightedAverageNumberOfDilutedSharesOutstanding",value:7446000000};
const run=(facts,change={})=>bridge({...q,facts,...change});
const result=run([b,a,{...b,basis:"year_to_date",value:99},{...a,basis:"point_in_time"}]);
assert.equal(result.difference,20000000);
assert.equal(result.pct.toFixed(2),"0.27");
assert.equal(run([a,{...b,value:a.value}],{form:"10-Q/A"}).pct,0);
for (const change of [{value:a.value-1},{value:Infinity},{value:1.5},{basis:"year_to_date"},{tag:a.tag},
  {unit:"USD"},{start:"2026-07-02"},{end:"2026-10-01"},{filed:"2026-10-27"},{accession:"0001193125-26-333333"}])
  assert.equal(run([a,{...b,...change}]),null);
for (const facts of [null,[],[a],[b],[a,b,b],[{...a,value:0},b],[a,b].map(r=>({...r,start:"2026-01-01"}))])
  assert.equal(run(facts),null);
assert.equal(run([a,b],{form:"10-K"}),null);
report.as_of=q.filed;
assert.equal(run([a,b]),null);
report.as_of="2026-10-27";
assert.equal(run([a,b]),null);

report.as_of="2026-10-29";
const msft={ticker:"MSFT",cik:"0000789019"},apple={ticker:"AAPL",cik:"0000320193"};
const identified={...q,cik:msft.cik,facts:[a,b]};
assert.equal(bridge(identified,msft).difference,20000000);
assert.equal(bridge({...identified,cik:789019},msft).difference,20000000);
assert.equal(bridge(identified,apple),null);
assert.equal(bridge({...identified,facts:[a,{...b,cik:apple.cik}]},msft),null);
for(const cik of [undefined,"",null,{},[msft.cik],0,apple.cik]) {
  assert.equal(bridge({...identified,cik},msft),null);
}
assert.equal(bridge({...identified,cik:undefined},apple),null);
assert.equal(bridge({...identified,cik:undefined,ticker:"MSFT"},msft),null);
assert.equal(bridge(identified,{cik:[msft.cik]}),null);
assert.equal(bridge(identified,{cik:"789019.00"}),null);
