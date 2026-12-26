const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const source=["workbench","valuation","scan","terminal"].map(f=>fs.readFileSync("research/"+f+".js","utf8")).join("\n");
const cik="0000000123", as_of="2026-12-25";
const years=[2025,2024,2023,2022,2021].map((y,i)=>({
  start:y+"-01-01",end:y+"-12-31",filed:(y+1)+"-01-16",
  accession:cik+"-"+(y-1999)+"-000001",cash:[10,6,0,4,5][i],payment:2
}));
function check(edit=()=>{}) {
  const [h,p]=years;
  const row={cik,ticker:"UNIT",period_end:h.end,prior_end:p.end,
    metrics:{operating_cash:10,capex:2,free_cash_flow:8},
    period_starts:{operating_cash:h.start,capex:h.start},evidence:{},
    selection:{values:{fcf_consistency:.8,fcf:8}},
    screens:{quality:{score:60,rank:9,components:{
      fcf_consistency:{value:.8,percentile:75},fcf_growth_1y:{value:1,percentile:88}}}},
    cash_basis:{cik,count:5,periods:structuredClone(years)}};
  for(const [key,tag] of [["operating_cash","NetCashProvidedByUsedInOperatingActivities"],
                       ["capex","PaymentsToAcquirePropertyPlantAndEquipment"]]) {
    row.evidence[key]={filed:h.filed,accession:h.accession,tag};
  }
  edit(row);
  const report={as_of,rows:[row],financial_history_root:"index-financials",sec_issuers:true};
  const before=structuredClone(row);
  const scan=vm.runInNewContext(source+";localScan",{TextEncoder,report,$:()=>({addEventListener(){}})});
  const result=factor=>scan([row],{strategy:"quality",minScore:0,limit:10,weights:{[factor]:1}},
    {weights:{[factor]:1}}).matches[0]?.score;
  assert.equal(row.screens.quality.score,60);
  assert.equal(row.screens.quality.rank,9);
  assert.deepEqual(row.cash_basis,before.cash_basis);
  return [row.selection.values.fcf_consistency,result("fcf_consistency"),result("fcf_growth_1y")];
}
test("adjacent 3–5 year cash observations support only the recorded values",()=>{
  assert.deepEqual(check(),[.8,75,88]);
  assert.deepEqual(check(r=>{r.cash_basis.periods.length=3;r.cash_basis.count=3;
    r.selection.values.fcf_consistency=r.screens.quality.components.fcf_consistency.value=2/3;}),[2/3,75,88]);
  assert.deepEqual(check(r=>r.cash_basis.periods.pop()),[null,undefined,88]);
  assert.deepEqual(check(r=>r.screens.quality.components.fcf_consistency.value=.4),[null,undefined,88]);
  assert.deepEqual(check(r=>r.screens.quality.components.fcf_growth_1y.value=2),[.8,75,undefined]);
  assert.deepEqual(check(r=>r.cash_basis.periods[1].cash=2),[null,undefined,undefined]);
});
test("no support from another issuer, future, missing, duplicate or contradictory receipts",()=>{
  for (const change of [
    r=>delete r.cash_basis,r=>r.cash_basis.cik="0000000124",r=>r.cash_basis.count=4,
    r=>r.cash_basis.periods[1].filed=as_of,r=>r.cash_basis.periods[1].end="2024-02-30",
    r=>r.cash_basis.periods[1].start="2024-02-01",r=>r.cash_basis.periods[1]=years[0],
    r=>r.cash_basis.periods[1].cash=false,r=>r.cash_basis.periods[1].accession="not an accession",
    r=>r.cash_basis.periods[1].payment=-1,r=>r.prior_end="2023-12-31",
    r=>r.evidence.capex.filed="2026-01-18",r=>r.period_starts.operating_cash="2025-01-02",
    r=>r.cash_basis.periods[0].cash=11
  ]) assert.deepEqual(check(change),[null,undefined,undefined]);
});
