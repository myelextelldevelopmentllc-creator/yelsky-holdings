"use strict";
const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const read=name=>fs.readFileSync("research/"+name+".js","utf8");
const source=["terminal","valuation","funnel"].map(read).join("\n");
const report={as_of:"2026-12-25",sec_issuers:4464};
const api=vm.runInNewContext(source+";({annualDiagnostics,annualReceipts,annualCashChecks})",{report,TextEncoder});
const code=read("funnel");
const standalone=vm.runInNewContext(code.slice(code.indexOf("function annualCashChecks("))+";annualCashChecks");
const cik="0000066740", first="2022-02-10";
const link="https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm";
// The cash flows and original FY2020 figures are reported in the 2020 10-K.
// The 2021 10-K contains both income columns on the new basis. USD millions.
// See docs/ANNUAL_CASH_CHECKS.md for the statements, periods and SEC links.
const fields={
  net_income:["NetIncomeLoss",5921,5449,4517],
  operating_cash:["NetCashProvidedByUsedInOperatingActivities",7454,8113,7070],
  capex:["PaymentsToAcquirePropertyPlantAndEquipment",1603,1501,1699],
  revenue:["Revenues",35355,32184,32136],
  operating_income:["OperatingIncomeLoss",7369,7161,6174],
  assets:["Assets",47072,47344,44659],
  equity:["StockholdersEquity",15046,12867,10063],
  current_assets:["AssetsCurrent",15403,14982,12971],
  current_liabilities:["LiabilitiesCurrent",9035,7948,9222],
  debt_noncurrent:["LongTermDebtNoncurrent",16056,17989,17518],
  liabilities:["Liabilities",31955,34413,34533],
  retained_earnings:["RetainedEarningsAccumulatedDeficit",45821,43821,42130]
};
const older={accession:"0001558370-21-000737",filed:"2021-02-04"};
const revised={accession:"0000066740-22-000010",filed:"2022-02-09"};
function year(period,original=false) {
  const i=2021-period, values={}, evidence={}, period_starts={};
  for(const [j,[key,[tag,...amount]]] of Object.entries(fields).entries()) {
    const balance=j>=5;
    const previous=original || (i===2 && balance);
    if(!balance) period_starts[key]=period+"-01-01";
    if(previous && key==="net_income") amount[i]=i===1?5384:4570;
    if(previous && key==="retained_earnings") amount[i]=i===1?43761:42135;
    values[key]=amount[i]*1e6;
    evidence[key]={tag,...(previous?older:revised)};
  }
  return {period_end:period+"-12-31",values,evidence,period_starts};
}
const series=original=>[year(2021),year(2020,original),year(2019,true)];
// The market value and issuance selection exercise the form as scenario inputs.
const calc=(history,day=report.as_of,id=cik)=>api.annualDiagnostics(history,day,"yes",100e9,true,id);
const tables=(history,day=report.as_of)=>[
  calc(history,day).cashChecks, api.annualCashChecks(history,day,cik), standalone(history,day,cik)];
const get=(table,label)=>table.find(x=>x.label===label);
const conversions="Cash conversion", accrual="Accruals / average assets";
const near=(a,b)=>assert.ok(Number.isFinite(a) && Math.abs(a-b)<1e-11,a+" != "+b);
test("3M holds only the mixed pension comparison and keeps independent observations and ratios",()=>{
  for(const day of [first,report.as_of])for(const legacy of [false,true]){
    const rows=series(true);
    if(legacy) for(const row of rows) delete row.period_starts;
    const before=structuredClone(rows), d=calc(rows,day);
    assert.equal(d.pensionScope.source,link);
    assert.equal(d.pensionScope.filed,"2022-02-09");
    assert.equal(d.score,null);
    const flags=Object.fromEntries(d.flags),v=Object.fromEntries(d.values);
    assert.equal(flags["ROA improved"],null);
    assert.equal(flags["Positive ROA"],true);
    assert.equal(flags["Cash exceeds income"],true);
    assert.equal(flags["Asset turnover improved"],true);
    near(v[accrual],-1533/47208);
    near(v["DuPont ROE"],5921/13956.5);
    near(d.z,1.2*6368/47072+1.4*45821/47072+3.3*7369/47072+0.6*100000/31955+35355/47072);
    for(const table of tables(rows,day)){
      const cash=get(table,conversions),acc=get(table,accrual);
      near(cash.now.value,7454/5921);
      near(cash.prior.value,8113/5384);
      near(acc.now.value,-1533/47208*100);
      near(acc.prior.value,-2729/46001.5*100);
      for(const item of [cash,acc]){
        assert.equal(item.change,null);
        assert.match(item.reason,/Pension accounting/);
      }
      near(get(table,"Free cash flow").change,100*(5851/6612-1));
      near(get(table,"Revenue").change,100*(35355/32184-1));
      assert.ok(get(table,"Operating cash").change<0);
    }
    assert.deepEqual(rows,before);
  }
});
test("the amended comparison, original pair, cutoff and unrelated issuer remain independent",()=>{
  const rows=series(false), view=calc(rows);
  assert.equal(view.pensionScope,null);
  assert.equal(Object.fromEntries(view.flags)["ROA improved"],true);
  for(const table of tables(rows)){
    near(get(table,conversions).change,7454/5921-8113/5449);
    near(get(table,accrual).change,100*(2664/46001.5-1533/47208));
  }
  for(const day of ["2021-02-05","2022-02-09",report.as_of]){
    const earlier=[year(2020,true),year(2019,true)];
    for(const table of tables(earlier,day))
      near(get(table,conversions).change,8113/5384-7070/4570);
    assert.equal(calc(earlier,day).pensionScope,null);
  }
  for(const day of ["2021-12-31","2022-02-09"]){
    for(const table of tables([year(2020),year(2019,true)],day))
      assert.equal(get(table,conversions).now.value,null);
    assert.equal(calc([year(2020),year(2019,true)],day).pensionScope,null);
  }
  const other=calc(series(true),report.as_of,"0000789019");
  assert.equal(other.pensionScope,null);
  assert.equal(Object.fromEntries(other.flags)["ROA improved"],true);
  near(get(other.cashChecks,conversions).change,7454/5921-8113/5384);
});
test("both directions and unverified amendments hold comparisons including cached and standalone views",()=>{
  for(const pair of [[year(2020),year(2019,true)],[year(2020,true),year(2019)]]) {
    for(const t of tables(pair)) assert.equal(get(t,conversions).change,null);
    const cached=api.annualReceipts({cik,history:pair},report.as_of);
    delete cached[0].presentation;
    const t=api.annualCashChecks(pair,report.as_of,cik,cached);
    assert.equal(get(t,conversions).change,null);
  }
  for(const index of [0,1])for(const edit of [
    h=>h.values.net_income++,
    h=>Object.values(h.evidence).forEach(x=>x.filed="2022-02-08"),
    h=>Object.values(h.evidence).forEach(x=>Object.assign(x,
      {accession:"0000066740-22-099999",form:"10-K/A",filed:"2022-03-14"})),
    h=>h.period_starts.net_income=h.period_end.slice(0,4)+"-01-02"
  ]){
    const rows=series(false);
    edit(rows[index]);
    const view=calc(rows);
    assert.equal(Object.fromEntries(view.flags)["ROA improved"],null,String(edit));
    for(const t of tables(rows)) for(const item of [conversions,accrual])
      assert.equal(get(t,item).change,null,String(edit));
  }
});
test("a pension mismatch blocks the ninth flag even if all other score inputs are present",()=>{
  for(const original of [false,true]){
    const rows=series(original);
    assert.equal(calc(rows).score,null); // No reported gross profit in these statements.
    // Synthetic control only. Supply a gross profit line based on filed sales less cost of sales.
    for(const [i,cost] of [18795,16605].entries()){
      const h=rows[i];
      h.values.gross_profit=h.values.revenue-cost*1e6;
      h.evidence.gross_profit={...h.evidence.revenue,tag:"GrossProfit"};
      h.period_starts.gross_profit=h.period_starts.revenue;
    }
    const view=calc(rows);
    assert.deepEqual(Array.from(view.flags,([,value])=>value),
      [true,true,original?null:true,true,true,false,false,false,true]);
    assert.equal(view.score,original?null:6);
  }
});

test("period starts cannot supply a missing date inside an amount-bearing filing receipt",()=>{
  for(const i of [0,1]) for(const [key,label] of [
    ["net_income",conversions],["operating_cash","Operating cash"],["capex","Capital expenditure"],
    ["operating_income","Operating margin"],["revenue","Revenue"]
  ]) for(const mode of ["valid","missing","null","different"]) {
    const history=series(false), row=history[i], proof=row.evidence[key];
    Object.assign(proof,{cik,taxonomy:"us-gaap",currency:"USD",unit:"USD",form:"10-K",
      value:row.values[key],end:row.period_end,start:row.period_starts[key]});
    const cache=api.annualReceipts({cik,history},report.as_of);
    if(mode==="missing") delete proof.start;
    if(mode==="null") proof.start=null;
    if(mode==="different") proof.start=row.period_end.slice(0,4)+"-01-02";
    const old=structuredClone(history), view=calc(history), ok=mode==="valid";
    assert.equal(view.evidence.some(([date,name])=>date===row.period_end && name===key),ok,key+" "+mode);
    for(const t of [...tables(history),api.annualCashChecks(history,report.as_of,cik,cache)]){
      const item=get(t,label);
      assert.equal(Number.isFinite(item[i?"prior":"now"].value),ok);
      assert.equal(Number.isFinite(item.change),ok);
      assert.ok(Number.isFinite(item[i?"now":"prior"].value));
    }
    if(key==="net_income"){
      assert.equal(Object.fromEntries(view.flags)["ROA improved"],ok?true:null);
      assert.equal(Object.fromEntries(view.flags)["Positive ROA"],i===0 && !ok?null:true);
    }
    assert.deepEqual(history,old);
  }
});
