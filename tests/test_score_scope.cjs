"use strict";
const test=require("node:test"),fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const source=["terminal","valuation","funnel"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const report={as_of:"2026-12-25",sec_issuers:4464};
const calculate=vm.runInNewContext(source+";annualDiagnostics",{TextEncoder,report});
const cik="0000066740";
// 3M FY2025 10-K, statements in USD millions. FY2023 balances from FY2024.
// https://www.sec.gov/Archives/edgar/data/66740/000006674026000014/mmm-20251231.htm
// https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm
const fields={
  revenue:["RevenueFromContractWithCustomerExcludingAssessedTax",24948,24575,24610],
  operating_income:["OperatingIncomeLoss",4629,4822,-10689],net_income:["NetIncomeLoss",3250,4173,-6995],
  operating_cash:["NetCashProvidedByUsedInOperatingActivities",2306,1819,6680],
  capex:["PaymentsToAcquirePropertyPlantAndEquipment",910,1181,1615],
  assets:["Assets",37733,39868,50580],equity:["StockholdersEquity",4702,3842,4807],
  current_assets:["AssetsCurrent",16387,15884,16379],current_liabilities:["LiabilitiesCurrent",9595,11256,15297],
  liabilities:["Liabilities",32986,35974,45712],retained_earnings:["RetainedEarningsAccumulatedDeficit",38258,36797,37479]
};
function packets() {
  return [2025,2024,2023].map((year,i)=>{
    const row={period_end:year+"-12-31",values:{},evidence:{}};
    for(const [index,[key,[tag,...amounts]]] of Object.entries(fields).entries()) {
      row.values[key]=amounts[i]*1e6;
      row.evidence[key]={tag,...(year===2023 && index>=5?
        {accession:"0000066740-25-000006",filed:"2025-02-05"}:
        {accession:"0000066740-26-000014",filed:"2026-02-03"}),...(index<5?{start:year+"-01-01"}:{})};
    }
    return row;
  });
}
// The market input is an explicit scenario, not an observed quote.
const diagnostics=rows=>calculate(rows,report.as_of,"no",100e9,true,cik);
test("2025 can support a standalone Z proxy but comparison with recast 2024 cannot score turnover",()=>{
  const rows=packets(), before=JSON.stringify(rows), view=diagnostics(rows);
  assert.equal(view.zScope,undefined);
  assert.ok(Math.abs(view.z-(1.2*6792/37733+1.4*38258/37733+3.3*4629/37733+0.6*100000/32986+24948/37733))<1e-12);
  assert.equal(view.turnoverScope.filed,"2025-02-05");
  assert.equal(view.flags.find(([k])=>k==="Asset turnover improved")[1],null);
  assert.equal(view.score,null);
  assert.ok(Number.isFinite(Object.fromEntries(view.values)["DuPont ROE"]));
  assert.equal(JSON.stringify(rows),before);
});
test("2024 blocks both mixed-scope proxies and preserves same-scope free cash and accrual inputs",()=>{
  const view=diagnostics(packets().slice(1));
  assert.equal(view.zScope.reason,"Continuing and consolidated operations");
  assert.equal(view.zScope.accession,"0000066740-25-000006");
  assert.equal(view.z,null);
  assert.equal(view.score,null);
  assert.equal(view.driverReason,view.zScope.reason);
  assert.equal(view.cashChecks.find(c=>c.label==="Free cash flow").now.value,638e6);
  assert.equal(Object.fromEntries(view.values)["Net margin"],null);
  assert.equal(Object.fromEntries(view.flags)["Positive operating cash"],true);
});
test("a late separate revenue receipt cannot re-enable the Z proxy",()=>{
  const rows=packets().slice(1);
  rows[0].evidence.revenue.accession="0000066740-26-900001"; // synthetic later receipt
  rows[0].evidence.revenue.filed=report.as_of;
  const view=diagnostics(rows);
  assert.equal(view.z,null);
  assert.equal(view.zScope.reason,"Continuing and consolidated operations");
});

test("contradicting the same accession suppresses all of its fields",()=>{
  const rows=packets().slice(1);
  rows[0].evidence.revenue.filed=report.as_of;
  const view=diagnostics(rows);
  assert.equal(view.z,null);
  assert.equal(view.zScope,undefined);
  assert.equal(view.score,null);
  assert.equal(view.cashChecks.find(c=>c.label==="Free cash flow").now.value,null);
});
