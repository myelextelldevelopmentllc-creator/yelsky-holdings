const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const src=fs.readFileSync("research/funnel.js","utf8");
const calc=vm.runInNewContext(src.slice(src.indexOf("function annualDiagnostics("))+";annualDiagnostics");
const history=[2025,2024,2023].map((year,i)=>{
  const values={net_income:10-i,operating_cash:12,revenue:100-10*i,gross_profit:50-10*i,assets:100,
    equity:50,current_assets:40,current_liabilities:20+i,debt_noncurrent:10+i,liabilities:50,
    interest_expense:5,operating_income:20,retained_earnings:10};
  return {period_end:year+"-12-31",values,evidence:Object.fromEntries(Object.keys(values).map(k=>
    [k,{tag:k,accession:"test",filed:(year+1)+"-02-01"}]))};
});
const run=()=>calc(history,"2026-02-02","no",100,true);
const a=run();
assert.equal(a.score,9);
assert.equal(a.values.at(-1)[1],.2);
assert.equal(a.values[2][1],4);
assert.equal(a.values[3][1],-.02);
assert.ok(Math.abs(a.z-3.24)<1e-10);
assert.equal(calc(history,"2026-02-02","",100,false).score,null);
assert.equal(calc(history,"2026-02-02","no",100,false).z,null);
assert.equal(calc(history,"2026-02-01","no",100,true).values[0][1],null);
history[0].values.current_liabilities=0;
assert.equal(run().values[0][1],null);
assert.equal(run().score,null);
history.splice(1,1);
assert.equal(run().values.at(-1)[1],null);
console.log("Annual cutoffs, DuPont, coverage, F-score, Z proxy, denominator and period gap checks passed");
