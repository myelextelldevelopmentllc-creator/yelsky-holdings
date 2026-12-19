const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const screen=vm.runInNewContext(fs.readFileSync("research/scan.js","utf8")+";creditUniverse");
const metrics={cash:2,debt_current:10,operating_income:1,interest_expense:2,current_assets:20,current_liabilities:30,
  operating_cash:-1,net_income:5,equity:-2};
const row={ticker:"AA",cik:"0000000001",metrics,period_end:"2025-12-31",category:"operating",
  evidence:Object.fromEntries(Object.keys(metrics).map(k=>[k,{filed:"2026-01-31",tag:k,accession:"0000000001-26-000001"}]))};
const calc=()=>screen([row,{...row,ticker:"BB"}],"2026-02-01").eligible[0];
assert.equal(calc().score,5);
assert.equal(calc().tickers.size,2);
assert.equal(calc().shortfall,8);
assert.equal(calc().coverage,.5);
assert.equal(calc().downside,true);
assert.equal(screen([row],"2026-01-31").eligible[0].known,0);
assert.equal(screen([row],"2027-12-31").excluded,1);
assert.equal(screen([{...row,category:"bank"}],"2026-02-01").excluded,1);
metrics.interest_expense=0;
assert.equal(calc().score,null);
assert.equal(calc().coverage,null);
metrics.cash=null;
assert.equal(calc().shortfall,null);
row.evidence.operating_cash.filed="2026-02-30";
assert.equal(calc().downside,null);
console.log("Five-rule score, cutoff, issuer aliases, stale years, sector exclusions and missing inputs passed");
