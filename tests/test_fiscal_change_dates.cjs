const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/valuation.js","utf8");
const {annualReceipts,filedComparison,annualFactorView,statementMix,statementMixExport}=
  vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+
    ";({annualReceipts,filedComparison,annualFactorView,statementMix,statementMixExport})");
const cik="0000789019",cut="2026-07-30";
const tags={revenue:"Revenues",operating_income:"OperatingIncomeLoss",assets:"Assets",
  operating_cash:"NetCashProvidedByUsedInOperatingActivities",capex:"PaymentsToAcquirePropertyPlantAndEquipment"};
function year(y,start) {
  const vals=y===2026?[331839,155237,758376,182935,115948]:[281724,128528,619003,136162,64551];
  const keys=Object.keys(tags);
  return {period_end:y+"-06-30",values:Object.fromEntries(keys.map((k,i)=>[k,vals[i]*1e6])),
    evidence:Object.fromEntries(keys.map(k=>[k,{filed:"2026-07-29",accession:"0001193125-26-323660",
      tag:tags[k]}])),period_starts:Object.fromEntries(keys.filter(k=>k!=="assets").map(k=>[k,start]))};
}
for(const start of ["2025-07-01","2025-06-30","2025-07-03",undefined]){
  const periods=annualReceipts({cik,history:[year(2026,start),year(2025,"2024-07-01")]},cut);
  const adjacent=!start||start==="2025-07-01";
  const line=(section,name)=>filedComparison(periods,0,section).find(v=>v.name===name);
  for(const [section,name,value] of [["Income","revenue",331839e6],["Cash","capex",115948e6],
    ["Ratios","Free cash flow",66987e6]]){
    const row=line(section,name);
    assert.equal(row.a,value);
    assert.ok(row.b>0);
    assert.ok(row.pairs[0][0].url.endsWith("-index.htm"));
    assert.equal(Number.isFinite(row.delta),adjacent);
    assert.equal(Number.isFinite(row.growth),adjacent);
    assert.equal(row.reason,adjacent?"":"Fiscal start differs");
  }
  assert.equal(line("Balance","assets").delta,139373e6);
  const factor=annualFactorView(periods,"2026-06-30",cut)[0];
  assert.equal(Number.isFinite(factor.growth),adjacent);
  assert.ok(Number.isFinite(factor.margin));
  const mix=statementMix(periods,0);
  const row=mix.series.find(x=>x.key==="operating_income");
  assert.ok(row.cells.every(c=>Number.isFinite(c.percent)));
  assert.equal(Number.isFinite(row.change),adjacent);
  assert.equal(row.reason,adjacent?"":"Fiscal start differs");
  assert.equal(mix.series.find(r=>r.key==="assets").change,0);
  if(!adjacent) assert.ok(JSON.stringify(statementMixExport(mix,cik,cut)).includes("Fiscal start differs"));
}
console.log("Comparable growth and cash deltas, point-in-time balances and common-size export passed");
