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
test("matching quarterly receipts must also reconcile the independent comparative columns",()=>{
  // MSFT, USD millions. One quarter after June 2026 year end.
  const cik="0000789019", keys=["operating_cash","capex"];
  const fy=pair("0001193125-26-323660","2026-07-29");
  const q=pair("0001193125-26-436133","2026-10-28");
  const facts=(start,end,values)=>q.map((s,i)=>({...s,cik,form:"10-Q",unit:"USD",taxonomy:"us-gaap",
    key:keys[i],start,end,basis:"three_months",value:values[i]}));
  const year={period_end:"2026-06-30",values:{operating_cash:182935,capex:115948,free_cash_flow:66987},
    period_starts:{operating_cash:"2025-07-01",capex:"2025-07-01"},evidence:{operating_cash:fy[0],capex:fy[1]}};
  const base={cik,history:[year,{period_end:"2025-06-30",values:{},evidence:{}}],
    period_end:year.period_end,metrics:year.values,evidence:year.evidence,
    quarterly_filing:{cik,status:"available",form:"10-Q",filed:q[0].filed,accession:q[0].accession,
      period_end:"2026-09-30",facts:facts("2026-07-01","2026-09-30",[58000,39367]),
      comparative_facts:facts("2025-07-01","2025-09-30",[45057,19394])},
    trailing:{status:"available",period_end:"2026-09-30",annual_end:year.period_end,comparable_end:"2025-09-30",
      operating_cash:195878,capex:135921,free_cash_flow:59957,current_ytd_fcf:18633,prior_ytd_fcf:25663,
      evidence:{current:q,prior:structuredClone(q)}}};
  assert.equal(view(base),59957);
  for (const change of [
    (t,f)=>f.comparative_facts[1].value++, t=>t.evidence.prior.forEach(x=>x.start=t.comparable_end),
    t=>t.evidence.current.forEach(x=>x.start=t.period_end),t=>t.cik="0000000001",
    t=>t.evidence.prior=fy,t=>{t.operating_cash++;t.current_ytd_fcf++;t.free_cash_flow++;},
    t=>{t.operating_cash++;t.capex++;}
  ]) {
    const r=structuredClone(base);
    change(r.trailing,r.quarterly_filing);
    assert.equal(view(r),null,change.toString());
    guard(r);
    assert.equal(r.trailing.free_cash_flow,null);
  }
});
