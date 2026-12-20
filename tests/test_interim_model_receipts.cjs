const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const code=["workbench","valuation","terminal"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const report={as_of:"2026-12-19",sec_issuers:1};
const {model,guard}=vm.runInNewContext(code+";({model:interimModelEvidence,guard:guardAnnualCash})",{report,TextEncoder});
const pair=(accession,filed)=>["NetCashProvidedByUsedInOperatingActivities","PaymentsToAcquirePropertyPlantAndEquipment"]
  .map(tag=>({tag,filed,accession}));
function row() {
  const annual=pair("0001213900-26-112531","2026-10-26");
  const current=pair("0001213900-26-116411","2026-11-05"),prior=pair("0001213900-25-112657","2025-11-19");
  // Controlled annual split for an independently reconciled FCF.
  return {cik:"0001901203",period_end:"2025-12-31",
    metrics:{operating_cash:-9755135,capex:0,free_cash_flow:-9755135},
    evidence:{operating_cash:annual[0],capex:annual[1]},
    trailing:{status:"available",annual_end:"2025-12-31",period_end:"2026-09-30",comparable_end:"2025-09-30",
      operating_cash:-16102237,capex:267714,free_cash_flow:-16369951,current_ytd_fcf:-12766989,
      prior_ytd_fcf:-6152173,evidence:{current,prior}}};
}
const view=x=>model(x)[0].rows[1][2].v;
test("UCFI historical packet mixed prior payment with later cash. Reject it before Scan and Models",()=>{
  const mixed=row(), raw=mixed.trailing;
  raw.evidence.prior[0]=raw.evidence.current[0];
  assert.equal(view(mixed),null);
  guard(mixed);
  assert.equal(mixed.trailing.status,"unavailable");
  assert.equal(mixed.trailing.free_cash_flow,null);
  assert.equal(mixed.metrics.free_cash_flow,-9755135);
  assert.equal(raw.free_cash_flow,-16369951);
  assert.equal(raw.evidence,mixed.trailing.evidence);
});
test("a separate complete earlier filing is eligible. Bad receipts are not",()=>{
  assert.equal(view(row()),-16369951);
  for(const change of [e=>e.prior.pop(),e=>e.current.reverse(),e=>e.prior[0].currency="GBP",
    e=>e.prior[0].accession="invalid",e=>e.current[1].cik="1",e=>e.current[1].filed="2026-11-06",
    e=>e.prior[0].start="2025-02-31",e=>e.current.forEach(x=>x.filed=report.as_of),
    e=>e.prior[1].end="2025-10-31",e=>e.prior[1].unit="shares",e=>delete e.current]){
    const r=row();
    change(r.trailing.evidence);
    assert.equal(view(r),null,change.toString());
  }
});
