const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),test=require("node:test");
const source=["valuation","terminal"].map(f=>fs.readFileSync("research/"+f+".js","utf8")).join("\n");
const cik="0001559720";
const {read,guard,report}=vm.runInNewContext(source+";({read:terminalAnnualHistory,guard:guardAnnualCash,report})",
  {report:{sec_issuers:1,as_of:"2026-12-19"}});
function history() {
  // Airbnb fiscal 2022. The retained operating cash observation is from a
  // later comparison than the 2022 PP&E outlay in the 2022 10-K.
  return {period_end:"2022-12-31",values:{operating_cash:3430000000,capex:25000000,free_cash_flow:3405000000},
    evidence:{operating_cash:{filed:"2025-02-13",accession:"0001559720-25-000010",tag:"NetCashProvidedByUsedInOperatingActivities"},
      capex:{filed:"2023-02-17",accession:"0001559720-23-000003",tag:"PaymentsToAcquirePropertyPlantAndEquipment"}}};
}
function matched() {
  const p=history();
  Object.assign(p.evidence.operating_cash,{filed:"2023-02-17",accession:"0001559720-23-000003"});
  return p;
}
test("Airbnb FY22 chart, summary and issuer metric lose only the unsupported derivation",()=>{
  const p=history(), row={cik,period_end:p.period_end,history:[p],metrics:p.values,evidence:p.evidence};
  guard(row);
  assert.equal(row.history[0].values.free_cash_flow,null);
  assert.equal(row.metrics.free_cash_flow,null);
  assert.equal(row.history[0].evidence,p.evidence);
  assert.equal(row.history[0].values.operating_cash,3430000000);
  assert.equal(row.history[0].values.capex,25000000);
  assert.deepEqual(p,history());
});
test("same filing, amount, duration, currency, issuer and cutoff are required",()=>{
  const valid=matched();
  assert.equal(read([valid],cik)[0],valid);
  for(const change of [
    p=>p.evidence.capex.filed="2023-02-18", p=>delete p.evidence.operating_cash,
    p=>p.evidence.capex.accession="0001559720-23-000004",p=>p.evidence.capex.tag="Unknown",
    p=>p.values.free_cash_flow++,p=>p.values.capex=NaN,
    p=>p.evidence.capex.unit="CAD", p=>p.evidence.capex.cik="0000789019",
    p=>p.evidence.operating_cash.end="2022-12-30",p=>p.evidence.capex.start="2022-03-31",
    p=>p.period_starts={capex:"2022-01-01",operating_cash:"2022-01-02"},
    p=>Object.values(p.evidence).forEach(x=>x.filed=report.as_of)
  ]) {
    const point=matched();
    change(point);
    assert.equal(read([point],cik)[0].values.free_cash_flow,null,change.toString());
  }
  for(const value of [0,-17]) {
    const p=matched();
    p.values={capex:0,operating_cash:value,free_cash_flow:value};
    assert.equal(read([p],cik)[0].values.free_cash_flow,value);
  }
  report.sec_issuers=0;
  try {const legacy=[history()];assert.equal(read(legacy,cik),legacy);}
  finally {report.sec_issuers=1;}
});

test("contradictory fiscal receipts do not reach GP, margin or annual outlay exports",()=>{
  for (const change of [
    null, x=>x.unit="shares",x=>x.currency="EUR",x=>x.cik="0000320193",
    x=>x.end="2022-05-10",x=>x.filed="2022-02-30",x=>x.filed=report.as_of,
    x=>x.accession="bad",x=>x.tag="Assets",x=>x.start="2022-07-01",x=>x.taxonomy="ifrs-full"
  ]) {
    const p=matched(), copy=p.evidence.operating_cash;
    p.values.revenue=200;
    p.values.operating_income=30;
    p.evidence.revenue={...copy,tag:"Revenues"};
    p.evidence.operating_income={...copy,tag:"OperatingIncomeLoss"};
    if(change) {change(p.evidence.operating_income);change(p.evidence.capex);}
    const row={cik,period_end:p.period_end,metrics:p.values,evidence:p.evidence};
    const context={report:{...report,rows:[row]}};
    const margin=vm.runInNewContext(source+";terminalMetric(report.rows[0],'margin')",context);
    const value=read([p],cik)[0].values;
    assert.equal(margin,change?null:15);
    assert.equal(value.capex,change?null:25000000);
    assert.equal(value.free_cash_flow,change?null:3405000000);
    const conflict=p.evidence.operating_income.filed!==copy.filed;
    assert.equal(value.operating_cash,conflict?null:3430000000);
    assert.equal(row.metrics.revenue,conflict?null:200);
    assert.equal(p.values.revenue,200);
    assert.equal(p.values.capex,25000000);
  }
});
test("different filings and starts block a margin, conflicting dates block both lines",()=>{
  for(const edit of [{accession:"0001559720-23-000004"},{filed:"2023-02-18"},{start:"2022-01-02"}]){
    const p=matched(), base={...p.evidence.operating_cash,start:"2022-01-01"};
    const row={cik,period_end:p.period_end,metrics:{revenue:100,operating_income:35},evidence:{
      revenue:{...base,tag:"Revenues"},operating_income:{...base,tag:"OperatingIncomeLoss",...edit}}};
    const margin=vm.runInNewContext(source+";terminalMetric(report.rows[0],'margin')",{report:{...report,rows:[row]}});
    assert.equal(margin,null);
    assert.equal(row.metrics.operating_income,edit.filed?null:35);
    assert.equal(row.metrics.revenue,edit.filed?null:100);
  }
});
