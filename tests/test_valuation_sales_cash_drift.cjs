const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");
const source = ["workbench","valuation"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const report={sec_issuers:true,as_of:"2026-12-25"};
const {reviewedStatementHistory,financialSections}=vm.runInNewContext(
  source+";({reviewedStatementHistory,financialSections})",{TextEncoder,report});

function annual(year) {
  const common={filed:year+"-08-10",accession:"0000000001-"+String(year).slice(-2)+"-000001"};
  const evidence={
    revenue:{...common,tag:"Revenues"},
    operating_cash:{...common,tag:"NetCashProvidedByUsedInOperatingActivities"},
    capex:{...common,tag:"PaymentsToAcquirePropertyPlantAndEquipment"}
  };
  return {period_end:year+"-06-30",values:{revenue:15,operating_cash:5,capex:7,free_cash_flow:-2},evidence};
}
function verify(edit,expected,cutoff=report.as_of) {
  const row={cik:"0000000001",history:[2026,2025,2024,2023,2022,2021].map(annual),model:{warnings:[]}};
  edit(row.history[2]);
  const original=JSON.stringify(row);
  const trend=reviewedStatementHistory(row,cutoff);
  const sections=financialSections(row,{},null,"proxy",false,false,cutoff);
  for (const [key,label] of [["free_cash_flow","Free cash flow"],["revenue","Revenue"]]) {
    const cells=sections.slice(0,3).flatMap(s=>s.rows).find(r=>r.cells[0].startsWith(label)).cells;
    for (const [i,h] of trend.entries()) assert.equal(cells[i+1].v,h.values[key]??null);
  }
  assert.equal(trend.length,5);
  assert.deepEqual([trend[2].values.revenue??null,trend[2].values.free_cash_flow],expected);
  assert.equal(JSON.stringify(row),original);
}
test("the same five fiscal periods support identical table, workbook and trend values",()=>{
  verify(()=>{},[15,-2]);
  verify(h=>{h.values.capex=5;h.values.free_cash_flow=0;},[15,0]);
  verify(()=>{},[null,null],"2024-08-10");
  verify(()=>{},[15,-2],"2024-08-11");
});
test("a matching difference cannot bridge a filing or unit conflict",()=>{
  for(const patch of [{filed:"2024-08-11"},{accession:"0000000001-24-000002"},{currency:"EUR"},
    {tag:"Revenues"},{filed:"2026-12-25"},{cik:"2"},{end:"2024-07-01"}]) {
    verify(h=>Object.assign(h.evidence.capex,patch),[15,null]);
  }
  verify(h=>{h.values.capex=-5;h.values.free_cash_flow=10;},[15,null]);
  verify(h=>{delete h.evidence.operating_cash;},[15,null]);
  verify(h=>{h.values.free_cash_flow=-1;},[15,null]);
  verify(h=>{h.period_starts={operating_cash:"2023-07-01",capex:"2023-07-02"};},[15,null]);
  verify(h=>{h.evidence.revenue.unit="shares";},[null,-2]);
});
