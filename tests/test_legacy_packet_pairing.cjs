"use strict";
const {test}=require("node:test");
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const code=["workbench","terminal","valuation"].map(s=>fs.readFileSync("research/"+s+".js","utf8")).join("\n");
const report={as_of:"2026-12-25",sec_issuers:4464,snapshot_id:"archived"};
const row={cik:"0000789019",period_end:"2026-06-30",history_path:"index-financials/0000789019.json",
  metrics:{revenue:331839000000},evidence:{revenue:{accession:"0001193125-26-323660",
    filed:"2026-07-29",tag:"RevenueFromContractWithCustomerExcludingAssessedTax"}}};
function packet(){
  return {as_of:report.as_of,snapshot_id:report.snapshot_id,history:[
    {period_end:row.period_end,values:{...row.metrics},evidence:structuredClone(row.evidence)}
  ]};
}
function api(data,settings=report){
  return vm.runInNewContext(code+";({verifiedAnnualHistory,issuerAccounts,annualPacketOwner})",
    {report:settings,fetch:async()=>({ok:true,json:async()=>data})});
}
test("legacy SEC histories require an exact fiscal end, amount, concept, filing date and accession",async()=>{
  const good=packet(), reader=api(good);
  assert.equal(await reader.verifiedAnnualHistory(row),good);
  for(const change of [
    h=>h.period_end="2026-06-29", h=>h.values.revenue=478834000000, h=>delete h.values,
    h=>h.evidence.revenue.tag="Revenues",h=>h.evidence.revenue.accession="0000320193-26-000026",
    h=>h.evidence.revenue.filed="2026-07-30",h=>h.evidence.revenue.cik="0000320193",
    h=>h.evidence.revenue.end="2026-06-29",h=>h.evidence.revenue.value="331839000000",
    h=>h.annual_exclusions={revenue:"conflicting_annual_observations"},h=>delete h.evidence
  ]){
    const wrong=packet();
    change(wrong.history[0]);
    await assert.rejects(api(wrong).verifiedAnnualHistory(row),/issuer and snapshot/);
    assert.throws(()=>reader.issuerAccounts(row,wrong,report.as_of),/does not match/);
  }
  for(const history of [[],[null],[...packet().history,{period_end:"2026-09-30"}]]) {
    assert.equal(reader.annualPacketOwner(row,{...good,history}),false);
  }
  assert.equal(reader.annualPacketOwner({...row,period_end:null,evidence:{}},{...good,history:[]}),true);
  assert.equal(reader.annualPacketOwner({...row,period_end:null,evidence:{}},good),false);
});
test("one intact shared observation survives unrelated gaps, with no downgrade for new reports",()=>{
  const good=packet(),issuer=structuredClone(row);
  issuer.evidence.assets={...row.evidence.revenue,tag:"Assets"};
  issuer.metrics.assets=758376000000;
  assert.equal(api(good).annualPacketOwner(issuer,good),true);
  assert.equal(api(good,{...report,financial_history_root:"index-financials"}).annualPacketOwner(issuer,good),false);
  assert.equal(api(good).annualPacketOwner(issuer,{...good,cik:"0000320193"}),false);
  for(const damaged of [{accession:"0000000000-26-000002"},{accession:"0001193125-26-000000"},
      {tag:""},{filed:"2026-06-01"},{filed:report.as_of},{filed:"2026-09-31"}]){
    const data=packet(),bad=structuredClone(row);
    Object.assign(data.history[0].evidence.revenue,damaged);
    Object.assign(bad.evidence.revenue,damaged);
    assert.equal(api(data).annualPacketOwner(bad,data),false);
  }
});
test("a deliberate revision comparison can identify an archived issuer by a prior filed observation",()=>{
  const previous=packet(), apiFor=api(previous);
  const issuer={...row,history:previous.history};
  const revised=packet();
  revised.history.unshift({period_end:"2026-09-30",values:{},evidence:{}});
  assert.equal(apiFor.annualPacketOwner(issuer,revised),false);
  assert.equal(apiFor.annualPacketOwner(issuer,revised,{comparison:true}),true);
  revised.history[1].values.revenue=1;
  assert.equal(apiFor.annualPacketOwner(issuer,revised,{comparison:true}),false);
});
