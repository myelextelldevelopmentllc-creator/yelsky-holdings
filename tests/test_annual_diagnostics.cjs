const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const src=["valuation","terminal","funnel"].map(name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n");
const calc=vm.runInNewContext(src+";annualDiagnostics",{TextEncoder});
const cik="0000000123";
const tags={net_income:"NetIncomeLoss",operating_cash:"NetCashProvidedByUsedInOperatingActivities",
  revenue:"Revenues",gross_profit:"GrossProfit",assets:"Assets",equity:"StockholdersEquity",
  current_assets:"AssetsCurrent",current_liabilities:"LiabilitiesCurrent",debt_noncurrent:"LongTermDebtNoncurrent",
  liabilities:"Liabilities",interest_expense:"InterestExpense",operating_income:"OperatingIncomeLoss",
  retained_earnings:"RetainedEarningsAccumulatedDeficit"};
const history=[2025,2024,2023].map((year,i)=>{
  const values={net_income:10-i,operating_cash:12,revenue:100-10*i,gross_profit:50-10*i,assets:100,
    equity:50,current_assets:40,current_liabilities:20+i,debt_noncurrent:10+i,liabilities:50,
    interest_expense:5,operating_income:20,retained_earnings:10};
  return {period_end:year+"-12-31",values,evidence:Object.fromEntries(Object.keys(values).map(k=>
    [k,{tag:tags[k],accession:"0001193125-"+String(year+1).slice(-2)+"-123456",filed:(year+1)+"-02-01"}]))};
});
const run=(data=history)=>calc(data,"2026-02-02","no",100,true,cik);
const a=run();
assert.equal(a.score,9);
assert.equal(a.values.at(-1)[1],.2);
assert.equal(a.values[2][1],4);
assert.equal(a.values[3][1],-.02);
assert.ok(Math.abs(a.z-3.24)<1e-10);
assert.equal(calc(history,"2026-02-02","",100,false,cik).score,null);
assert.equal(calc(history,"2026-02-02","no",100,false,cik).z,null);
assert.equal(calc(history,"2026-02-01","no",100,true,cik).values[0][1],null);
assert.equal(a.driverReason,undefined);
assert.equal(a.values.at(-4)[1],.1);
assert.equal(a.values.at(-3)[1],1);
assert.equal(a.values.at(-2)[1],2);
assert.throws(()=>run([{...history[0],cik:"0000000124"}]),/issuer/);
for(const edit of [
  (a,b)=>{b.evidence.equity.accession="0001193125-25-123457";},
  a=>{a.evidence.net_income.filed="2026-01-30";},
  a=>{a.evidence.net_income.start="2025-01-03";},
  a=>{a.period_starts={revenue:"2025-01-03"};},
  a=>{a.period_starts={revenue:"2025-01-02"};a.evidence.revenue.start="2025-01-01";},
  (a,b)=>{b.period_end="2025-01-16";}, // 349 days
  (a,b)=>{b.period_end="2024-12-15";}, // 381 days
  (a,b)=>{b.values.equity=0;},
  ...[{unit:"shares"},{currency:"EUR"},{form:"10-Q"},{taxonomy:"ifrs-full"},{cik:124},
    {tag:"NetIncomeLoss"},{tag:"Unknown"},{accession:"test"},{filed:"2026-02-02"},{filed:"2026-02-30"}]
    .map(patch=>a=>Object.assign(a.evidence.revenue,patch))
]) {
  const rows=JSON.parse(JSON.stringify(history));
  edit(...rows);
  const result=run(rows);
  assert.ok(result.driverReason);
  assert.ok(result.values.slice(-4).every(([,v])=>v===null));
}
const wrongCurrency=JSON.parse(JSON.stringify(history));
wrongCurrency[0].evidence.revenue.currency="EUR";
assert.equal(run(wrongCurrency).cashChecks[0].now.value,null);
assert.equal(run(wrongCurrency).cashChecks[0].prior.value,90);
const latest=JSON.parse(JSON.stringify(history));
latest[0].evidence.revenue.accession="0001193125-26-123457";
assert.equal(run(latest).score,null);
assert.equal(run(latest).z,null);
assert.equal(run(latest).values[0][1],2);
history[0].values.current_liabilities=0;
assert.equal(run().values[0][1],null);
assert.equal(run().score,null);
history.splice(1,1);
assert.equal(run().values.at(-1)[1],null);
console.log("Annual cutoffs, DuPont, coverage, F-score, Z proxy, denominator and period gap checks passed");
