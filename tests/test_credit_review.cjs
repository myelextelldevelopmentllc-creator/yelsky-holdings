const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const read=name=>fs.readFileSync("research/"+name+".js","utf8");
const support=vm.runInNewContext(read("valuation")+";({annualReceipts,statementTags,sameAnnualFiling})",{TextEncoder});
const screen=vm.runInNewContext(read("scan")+";creditUniverse",support);
const tags=support.statementTags();
const metrics={cash:2,debt_current:10,operating_income:1,interest_expense:2,current_assets:20,current_liabilities:30,
  operating_cash:-1,net_income:5,equity:-2};
const row={ticker:"AA",cik:"0000000001",metrics,period_end:"2025-12-31",category:"operating",
  period_starts:Object.fromEntries(["operating_income","interest_expense","net_income","operating_cash"].map(k=>[k,"2025-01-01"])),
  evidence:Object.fromEntries(Object.keys(metrics).map(k=>[k,{filed:"2026-01-31",tag:tags[k][0],accession:"0000000001-26-000001"}]))};
const calc=()=>screen([row,{...row,ticker:"BB"}],"2026-02-01").eligible[0];
assert.equal(calc().score,5);
assert.equal(calc().tickers.size,2);
assert.equal(calc().shortfall,8);
assert.equal(calc().coverage,.5);
assert.equal(calc().downside,true);
assert.equal(screen([row],"2026-01-31").eligible[0].known,0);
assert.equal(screen([row],"2027-12-31").excluded,1);
assert.equal(screen([{...row,category:"bank"}],"2026-02-01").excluded,1);
for(const bad of [{tag:"interest_expense"},{tag:"NetIncomeLoss"},{filed:"2026-01-30"},{unit:"EUR"},
    {start:"2025-01-02"},{accession:"0000000001-26-000000"},{cik:"0000000002"},{form:"10-Q"},{value:999}]) {
  const changed=structuredClone(row);
  Object.assign(changed.evidence.interest_expense,bad);
  const result=screen([changed],"2026-02-01").eligible[0];
  assert.equal(result.coverage,null,JSON.stringify(bad));
  assert.equal(result.known,4);
  assert.equal(result.score,null);
}
for(const key of ["current_liabilities","debt_current","operating_income","equity"]) {
  const other=structuredClone(row);
  other.ticker="BB";
  other.metrics[key]=11;
  for(const pair of [[row,other],[other,row]]) {
    const result=screen(pair,"2026-02-01").eligible[0];
    assert.equal(result.score,null);
    assert.equal(result.evidence.some(v=>v[0]===key),false);
  }
}
const shifted=structuredClone(row);
shifted.period_starts.operating_cash="2025-01-02";
assert.equal(screen([shifted],"2026-02-01").eligible[0].downside,null);
const dated=structuredClone(row);
dated.evidence.debt_current.accession="0000000001-26-000002";
const review=screen([dated],"2026-02-01").eligible[0];
assert.equal(review.shortfall,null);
assert.equal(review.score,null);
assert.equal(review.coverage,0.5);
const legacy=structuredClone(row);
delete legacy.period_starts;
assert.equal(screen([legacy],"2026-02-01").eligible[0].downside,null);
assert.equal(screen([legacy],"2026-02-01").eligible[0].coverage,null);
assert.equal(screen([legacy],"2026-02-01").eligible[0].shortfall,8);
assert.equal(screen([row,{...row,category:"bank"}],"2026-02-01").eligible.length,0);
metrics.interest_expense=0;
assert.equal(calc().score,null);
assert.equal(calc().coverage,null);
metrics.cash=null;
assert.equal(calc().shortfall,null);
row.evidence.operating_cash.filed="2026-02-30";
assert.equal(calc().downside,null);
console.log("Five-rule score, cutoff, issuer aliases, stale years, sector exclusions and missing inputs passed");
