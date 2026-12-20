// Paired SEC flows require a common duration. Comparisons require a contiguous year.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=["valuation","terminal","funnel"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const {annualDiagnostics,annualCashChecks}=vm.runInNewContext(src+";({annualDiagnostics,annualCashChecks})",{TextEncoder});
const tags={revenue:"Revenues",gross_profit:"GrossProfit",operating_income:"OperatingIncomeLoss",
  capex:"PaymentsToAcquirePropertyPlantAndEquipment",operating_cash:"NetCashProvidedByUsedInOperatingActivities",
  current_assets:"AssetsCurrent",current_liabilities:"LiabilitiesCurrent"};
const cik="0000789019",cutoff="2026-07-30";
function year(y){
  const values=y===2026? [331839,225465,155237,115948,182935,207710,168825] :
    [281724,193893,128528,64551,136162,191131,141218];
  return {period_end:y+"-06-30",period_starts:{},
    values:Object.fromEntries(Object.keys(tags).map((k,i)=>[k,values[i]*1e6])),
    evidence:Object.fromEntries(Object.entries(tags).map(([k,tag])=>[k,{tag,accession:"0001193125-26-323660",filed:"2026-07-29"}]))};
}
function check(edit,verify){
  const years=[year(2026),year(2025)];
  edit(...years);
  for (const table of [annualCashChecks(years,cutoff,cik),annualDiagnostics(years,cutoff,"no",100,false,cik).cashChecks]){
    const data=Object.fromEntries(table.map(r=>[r.label,r]));
    assert.equal(data["Working capital"].now.value,38885000000);
    verify(data);
  }
}
const start="2025-07-01";
check(a=>{a.period_starts={revenue:"2025-07-03",gross_profit:start,operating_income:start,
  operating_cash:start,capex:"2025-07-04"};},d=>{
  for (const k of ["Gross margin","Operating margin","Free cash flow"]){
    assert.equal(d[k].now.value,null);
    assert.equal(d[k].change,null);
    assert.ok(Number.isFinite(d[k].prior.value));
  }
  for(const k of ["Revenue","Capital expenditure"]){
    assert.ok(Number.isFinite(d[k].now.value));
    assert.equal(d[k].change,null);
  }
});
check(a=>{a.period_starts.operating_cash=start;a.evidence.capex.start=start;},d=>{
  assert.equal(d["Free cash flow"].now.value,66987000000);
  assert.ok(Number.isFinite(d["Free cash flow"].change));
});
for(const bad of ["2025-07-00","2025-02-29","2026-06-01","2024-07-01","2025-07-02"]) {
  check(a=>{a.period_starts.capex=start;a.evidence.capex.start=bad;},d=>{
    assert.equal(d["Capital expenditure"].now.value,null);
    assert.equal(d["Free cash flow"].change,null);
    assert.ok(Number.isFinite(d["Operating cash"].change));
  });
}
check((a,b)=>{b.evidence.operating_cash.start="2024-07-01";b.period_starts.capex="2024-07-02";},d=>{
  assert.equal(d["Free cash flow"].now.value,66987000000);
  assert.equal(d["Free cash flow"].prior.value,null);
  assert.equal(d["Free cash flow"].change,null);
});
console.log("Annual durations, adjacent years, conflicting metadata and independent balance controls passed");
