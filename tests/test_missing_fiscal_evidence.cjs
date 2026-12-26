const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const source=["valuation","terminal","funnel"].map(k=>fs.readFileSync("research/"+k+".js","utf8")).join("\n");
const cik="0000789019", as_of="2026-12-25", snapshot_id="archive";
// MSFT 2026 Form 10-K, 0001193125-26-323660. R2 and R6, USD millions.
// https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R6.htm
// R6 presents payments as outflows. The retained us-gaap payment is positive.
const filed="2026-07-29",accession="0001193125-26-323660";
const tags={revenue:"RevenueFromContractWithCustomerExcludingAssessedTax",
  operating_income:"OperatingIncomeLoss",net_income:"NetIncomeLoss",
  operating_cash:"NetCashProvidedByUsedInOperatingActivities",capex:"PaymentsToAcquirePropertyPlantAndEquipment"};
function period(year,amounts) {
  const evidence={},values={};
  for (const [i,key] of Object.keys(tags).entries()) {
    evidence[key]={accession,filed,tag:tags[key]};
    values[key]=amounts[i]*1e6;
  }
  values.free_cash_flow=values.operating_cash-values.capex;
  return {period_end:year+"-06-30",values,evidence};
}
function archive() {
  return {as_of,snapshot_id,history:[
    period(2026,[331839,155237,133749,182935,115948]),
    period(2025,[281724,128528,101832,136162,64551]),
    period(2024,[245122,109433,88136,118548,44477])
  ]};
}
function read(packet,options={}) {
  const first=packet.history[0];
  const row={cik,period_end:first.period_end,history_path:"index-financials/"+cik+".json",
    metrics:structuredClone(first.values),evidence:structuredClone(first.evidence)};
  const report={sec_issuers:4464,as_of,snapshot_id,...options};
  const api=vm.runInNewContext(source+
    ";({terminalAnnualHistory,verifiedAnnualHistory,issuerAccounts,annualReceipts,annualFactorView,"+
    "filedComparison,reviewedStatementHistory,guardAnnualCash,periodBridge})",
    {report,TextEncoder,fetch:async()=>({ok:true,json:async()=>packet})});
  return {api,row};
}
const field=(x,k)=>x?.lines.find(v=>v.key===k)?.value??null;
const flow=x=>x?.calculations.find(v=>v.name==="Free cash flow")?.value??null;

test("missing legacy evidence withholds all affected chart values, including denied lines",async()=>{
  for (const mutate of [
    h=>delete h.evidence,h=>h.evidence=null,h=>h.evidence={},h=>h.evidence=[],
    h=>h.evidence="unavailable",h=>{delete h.evidence;h.annual_exclusions={capex:"unproved_annual_observation"};}
  ]) {
    const packet=archive();
    mutate(packet.history[1]);
    const before=structuredClone(packet);
    const {row,api}=read(packet);
    const p=await api.verifiedAnnualHistory(row);
    const [first,past,last]=api.terminalAnnualHistory(p.history,cik);
    assert.equal(first.values.free_cash_flow,66987e6);
    assert.equal(last.values.free_cash_flow,74071e6);
    for (const key of [...Object.keys(tags),"free_cash_flow"]) assert.equal(past.values[key],null,key);
    const accounts=api.issuerAccounts(row,p,as_of).years;
    assert.equal(accounts.some(r=>r.period===past.period_end),false);
    const workbook=api.reviewedStatementHistory({...row,history:p.history},as_of)[1];
    assert.equal(workbook.values.free_cash_flow,null);
    assert.deepEqual(packet,before);
  }
});

test("a single missing or incompatible payment leaves independent observations and other years",()=>{
  for (const edit of [
    h=>delete h.evidence.capex,h=>h.evidence.capex=null,h=>h.evidence.capex.unit="shares",
    h=>h.evidence.capex.currency="CAD",h=>h.evidence.capex.cik=320193,
    h=>h.evidence.capex.tag="Unknown",h=>h.evidence.capex.start="2025-01-01",
    h=>h.evidence.capex.end="2025-07-01",h=>h.evidence.capex.accession="0000000000-26-000000",
    h=>h.evidence.capex.value=999,h=>h.annual_exclusions={capex:"unverified"}
  ]) {
    const p=archive();edit(p.history[1]);
    const {api,row}=read(p);
    const chart=api.terminalAnnualHistory(p.history,cik)[1].values;
    const period=api.issuerAccounts(row,p,as_of).years[1];
    for (const k of Object.keys(tags)) {
      assert.equal(chart[k],field(period,k),k);
      assert.equal(chart[k],k==="capex"?null:p.history[1].values[k],k);
    }
    assert.equal(chart.free_cash_flow,null);
    assert.equal(flow(period),null);
  }
});

test("disputed stored FCF cannot reappear through ratios, factor history or accounts",()=>{
  for (const edit of [
    h=>h.values.capex+=2,h=>h.values.operating_cash-=1,h=>h.values.free_cash_flow=3,
    h=>h.values.free_cash_flow="71611000000",h=>h.values.free_cash_flow=null,
    h=>h.annual_exclusions={free_cash_flow:"withheld"}
  ]) {
    const p=archive();edit(p.history[1]);
    const {api,row}=read(p);
    const years=api.annualReceipts({cik,history:p.history},as_of);
    assert.equal(flow(years[1]),null);
    assert.equal(flow(api.issuerAccounts(row,p,as_of).years[1]),null);
    assert.equal(api.terminalAnnualHistory(p.history,cik)[1].values.free_cash_flow,null);
    assert.equal(api.annualFactorView(years,"2025-06-30",as_of)[0].fcf,null);
    const comparison=api.filedComparison(years,0,"Ratios").find(r=>r.name==="Free cash flow");
    assert.equal(comparison.a,66987e6);
    assert.equal(comparison.b,null);
    assert.equal(comparison.delta,null);
    assert.equal(field(years[1],"capex"),p.history[1].values.capex);
  }
  const p=archive();delete p.history[1].values.free_cash_flow;
  const {api,row}=read(p);
  assert.equal(flow(api.issuerAccounts(row,p,as_of).years[1]),71611e6);
  assert.equal(api.terminalAnnualHistory(p.history,cik)[1].values.free_cash_flow,undefined);
});

test("the issuer row observes denials and a lost summary receipt cannot authorize margin or cash",()=>{
  const p=archive(),{api,row}=read(p);
  for (const patch of [{evidence:null},{evidence:undefined},{annual_exclusions:{operating_income:"denied",capex:"denied"}}]){
    const copy={...structuredClone(row),...patch,selection:{values:{operating_margin:.4,fcf:66987e6}}};
    api.guardAnnualCash(copy);
    assert.equal(copy.metrics.capex,null);
    assert.equal(copy.metrics.operating_income,null);
    assert.equal(copy.selection.values.operating_margin,null);
    assert.equal(copy.selection.values.fcf,null);
  }
  assert.equal(row.metrics.capex,115948e6);
});

test("a contradictory annual result also withholds dependent trailing FCF",()=>{
  // https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/R6.htm
  const p=archive(),{api}=read(p);
  const q={status:"available",cik,period_end:"2026-09-30",form:"10-Q",filed:"2026-10-28",
    accession:"0001193125-26-436133",facts:[],comparative_facts:[]};
  const annual=p.history[0];
  annual.period_starts={};
  for (const [key,current,prior] of [["operating_cash",58000,45057],["capex",39367,19394]]) {
    annual.period_starts[key]="2025-07-01";
    const line={key,cik,tag:tags[key],basis:"three_months",unit:"USD",form:q.form,
      accession:q.accession,filed:q.filed,taxonomy:"us-gaap"};
    q.facts.push({...line,start:"2026-07-01",end:q.period_end,value:current*1e6});
    q.comparative_facts.push({...line,start:"2025-07-01",end:"2025-09-30",value:prior*1e6});
  }
  const readBridge=()=>api.periodBridge({cik,history:p.history,quarterly_filing:q},as_of);
  assert.equal(readBridge().derivedFCF,59957e6);
  annual.values.free_cash_flow++;
  assert.equal(readBridge().derivedFCF,null);
  assert.equal(readBridge().conflict,true);
});

test("invalid fiscal dates, repeated years, future filings and unlabelled non-SEC series",()=>{
  const p=archive(),{api}=read(p);
  const troubled=[...p.history,p.history[1],{...p.history[2],period_end:"2024-02-31"},
    {...p.history[1],period_end:"2027-06-30"}];
  const adjusted=api.terminalAnnualHistory(troubled,cik);
  assert.deepEqual(Array.from(adjusted,x=>x.period_end),["2026-06-30","2024-06-30"]);
  const early=read(p,{as_of:filed}).api.terminalAnnualHistory(p.history,cik);
  for(const h of early) assert.equal(h.values.free_cash_flow,null);
  const synthetic=[{period_end:"2025-06-30",values:{operating_cash:1,capex:3,free_cash_flow:-2}}];
  assert.equal(read(p,{sec_issuers:false}).api.terminalAnnualHistory(synthetic,cik),synthetic);
  assert.equal(api.terminalAnnualHistory(synthetic,cik)[0].values.free_cash_flow,null);
});
