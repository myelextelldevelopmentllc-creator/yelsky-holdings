"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=name=>fs.readFileSync("research/"+name+".js","utf8");
const report={snapshot_id:"msft",as_of:"2026-12-20"};
const row={cik:"0000789019"};
const {issuerAccounts,issuerCashConversion}=vm.runInNewContext(src("valuation")+"\n"+src("terminal")+
  ";({issuerAccounts,issuerCashConversion})",{report});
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

function audit(change=()=>{},before=report.as_of){
  const data=history();
  change(...data);
  const years=issuerAccounts(row,{...report,history:data},before).years;
  return issuerCashConversion(years);
}
const measure=(label,fn)=>audit(fn)[0].rows.find(x=>x.label===label);
assert.equal(audit(undefined,"2026-07-29").length,0);
assert.equal(audit(undefined,"2026-07-30").length,2);
assert.equal(audit()[0].period,"2026-06-30");
assert.equal(audit()[0].prior,"2025-06-30");
assert.equal(audit()[1].rows[0].change,null);
const free=measure("Free cash flow");
assert.equal(free.now,66987e6);
assert.equal(free.previous,71611e6);
assert.equal(free.change,-4624e6);
assert.equal(free.inputs.length,4);
for(const x of free.inputs) assert.equal(x.url,"https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm");
assert.equal(measure("PP&E payments").change,51397e6);
assert.equal(measure("Operating cash").change,46773e6);
assert.equal(measure("Working capital").change,-11028e6);
assert.equal(measure("Current ratio").now,207710/168825);
assert.equal(measure("Cash ratio").now,null);
assert.equal(measure("Net income less operating cash").now,-49186e6);
assert.equal(measure("Cash conversion").now,182935/133749);
assert.equal(measure("Capex / revenue").now,11594800/331839);
assert.equal(measure("FCF margin").now,6698700/331839);
for(const bad of [NaN,Infinity,"1",-5,null,undefined]){
  assert.equal(measure("Free cash flow",y=>y.values.capex=bad).now,null);
  assert.equal(measure("PP&E payments",y=>y.values.capex=bad).change,null);
}
// Same accession, incompatible dates for the two comparative columns.
// A separate later filing still withholds only its outlay.
assert.equal(audit(y=>y.evidence.capex.filed=report.as_of).length,0);
for(const patch of [{unit:"EUR"},{filed:report.as_of,accession:"0001193125-26-999998"},{form:"10-Q"},{cik:"1"},{tag:"Assets"},
  {accession:"0001193125-26-999999"},{end:"2026-06-29"}]){
  const m=measure("Free cash flow",y=>Object.assign(y.evidence.capex,patch));
  assert.equal(m.now,null);
  assert.equal(m.change,null);
  assert.equal(m.inputs.length,2);
}
assert.equal(measure("Cash conversion",y=>y.values.net_income=0).now,null);
assert.equal(measure("Cash conversion",y=>y.values.net_income=-1).now,null);
assert.equal(measure("Current ratio",y=>y.values.current_liabilities=0).now,null);
assert.equal(measure("Working capital",y=>y.values.current_liabilities=0).now,207710e6);
assert.equal(measure("Capex / revenue",y=>y.evidence.revenue.tag="Revenues").reason,"Tag changed");
assert.equal(measure("FCF margin",y=>delete y.values.revenue).now,null);
assert.equal(measure("Free cash flow",y=>delete y.values.revenue).now,66987e6);
assert.equal(measure("Free cash flow",y=>y.evidence.capex.start="2025-07-02").reason,"Fiscal start differs");
assert.equal(measure("Free cash flow",y=>{
  y.evidence.capex.start="2025-07-02";y.evidence.operating_cash.start="2025-07-01";
}).now,null);
assert.equal(measure("Working capital",(_,prior)=>prior.period_end="2024-06-30").change,null);
