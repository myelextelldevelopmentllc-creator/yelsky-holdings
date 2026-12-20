"use strict";
const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const src=fs.readFileSync("research/funnel.js","utf8");
const check=vm.runInNewContext(src.slice(src.indexOf("function annualCashChecks("))+";annualCashChecks");
// Microsoft 10-K, SEC accession 0001193125-26-323660. Values in USD millions.
const fields={
  revenue:["RevenueFromContractWithCustomerExcludingAssessedTax",331839,281724],
  gross_profit:["GrossProfit",225465,193893], operating_income:["OperatingIncomeLoss",155237,128528],
  current_assets:["AssetsCurrent",207710,191131], current_liabilities:["LiabilitiesCurrent",168825,141218],
  assets:["Assets",758376,619003], net_income:["NetIncomeLoss",133749,101832],
  operating_cash:["NetCashProvidedByUsedInOperatingActivities",182935,136162],
  capex:["PaymentsToAcquirePropertyPlantAndEquipment",115948,64551]};
const history=()=>[0,1].map(i=>({period_end:(2026-i)+"-06-30",
  values:Object.fromEntries(Object.entries(fields).map(([key,vals])=>[key,vals[i+1]*1e6])),
  evidence:Object.fromEntries(Object.entries(fields).map(([key,[tag]])=>[key,{tag,
    filed:"2026-07-29",accession:"0001193125-26-323660"}]))}));
function run(mut=()=>{},cutoff="2026-07-30"){
  const years=history();
  mut(years[0],years[1]);
  const result=check(years,cutoff,"0000789019");
  return Object.fromEntries(result.map(r=>[r.label,r]));
}
const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-7,x+" vs "+y);
const r=run();
near(r.Revenue.change,17.7886868);
near(r["Gross margin"].now.value,67.94409337);
near(r["Operating margin"].now.value,46.78081841);
near(r["Accruals / average assets"].now.value,-7.14197037);
near(r["Current ratio"].now.value,1.23032726);
assert.equal(r["Working capital"].now.value,38885000000);
assert.equal(r["Free cash flow"].now.value,66987000000);
assert.equal(r["Free cash flow"].prior.value,71611000000);
assert.equal(r["Capital expenditure"].now.value,115948000000);
near(r["Cash conversion"].now.value,182935/133749);
assert.equal(run(undefined,"2026-07-29").Revenue.now.value,null);
assert.equal(run((a,b)=>b.period_end="2024-06-30").Revenue.change,null);
assert.equal(run((a,b)=>b.values.revenue=0).Revenue.change,null);
assert.equal(run((a,b)=>b.evidence.revenue.tag="Revenues").Revenue.change,null);
assert.equal(run(a=>a.values.capex=-1)["Free cash flow"].now.value,null);
assert.equal(run(a=>a.values.current_liabilities=0)["Current ratio"].now.value,null);
assert.equal(run(a=>a.values.current_liabilities=0)["Working capital"].now.value,207710000000);
assert.equal(run(a=>delete a.evidence.operating_cash)["Free cash flow"].now.value,null);
assert.throws(()=>run((a,b)=>b.period_end=a.period_end));
assert.throws(()=>run(a=>a.period_end="2026-06-31"));
for(const patch of [{filed:"2026-07-28"},{accession:"0001193125-26-123000"},{unit:"EUR"},
    {accession:""},{end:"2025-06-30"},{cik:"320193"},{tag:"NetIncomeLoss"}]){
  const m=run(a=>Object.assign(a.evidence.capex,patch));
  assert.equal(m["Free cash flow"].now.value,null);
  assert.equal(m["Free cash flow"].change,null);
  assert.equal(m["Free cash flow"].prior.value,71611000000);
}
console.log("Annual cash, margin, liquidity and growth receipts checked against Microsoft FY2026");
