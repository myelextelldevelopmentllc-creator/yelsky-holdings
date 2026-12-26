"use strict";
// NVIDIA consolidated statements, USD millions. FY26 supplied both annual
// columns. Opening assets at Jan 28, 2024 come from FY25's balance sheet.
// https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm
// https://www.sec.gov/Archives/edgar/data/1045810/000104581025000023/nvda-20250126.htm
const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const source=name=>fs.readFileSync("research/"+name+".js","utf8");
const scripts=["valuation","terminal","funnel"].map(source).join("\n");
const {annualDiagnostics,annualCashChecks}=vm.runInNewContext(
  scripts+";({annualDiagnostics,annualCashChecks})",{TextEncoder});
const funnel=source("funnel");
const standalone=vm.runInNewContext(funnel.slice(funnel.indexOf("function annualCashChecks("))+";annualCashChecks");
const cik="0001045810", cutoff="2026-12-25";
const fields={
  revenue:["Revenues",215938,130497,60922],
  gross_profit:["GrossProfit",153463,97858],
  operating_income:["OperatingIncomeLoss",130387,81453],
  operating_cash:["NetCashProvidedByUsedInOperatingActivities",102718,64089],
  net_income:["NetIncomeLoss",120067,72880],
  current_assets:["AssetsCurrent",125605,80126],
  current_liabilities:["LiabilitiesCurrent",32163,18047],
  assets:["Assets",206803,111601,65728],
  equity:["StockholdersEquity",157293,79327],
  debt_noncurrent:["LongTermDebtNoncurrent",7469,8463]
};
const flows=["revenue","gross_profit","operating_income","operating_cash","net_income"];
const ends=["2026-01-25","2025-01-26","2024-01-28"];
const starts=["2025-01-27","2024-01-29","2023-01-30"];
function history(){
  return ends.map((period_end,i)=>{
    const values={}, evidence={}, period_starts={};
    for(const [key,[tag,...amounts]] of Object.entries(fields)){
      if(amounts[i]===undefined) continue;
      values[key]=amounts[i]*1e6;
      evidence[key]=i===2 && key==="assets"?{tag,filed:"2025-02-26",accession:"0001045810-25-000023"}:
        {tag,filed:"2026-02-25",accession:"0001045810-26-000021"};
      if(flows.includes(key)) period_starts[key]=starts[i];
    }
    return {period_end,values,evidence,period_starts};
  });
}
const run=(rows,issued="yes")=>annualDiagnostics(rows,cutoff,issued,null,false,cik);
const metric=(table,label)=>table.find(r=>r.label===label);
const flag=(result,label)=>result.flags.find(([key])=>key===label)[1];
const accrual="Accruals / average assets", leverage="Lower noncurrent debt / average assets";
const near=(x,y)=>assert.ok(Number.isFinite(x) && Math.abs(x-y)<1e-10,x+" vs "+y);
const actual=history(), before=JSON.stringify(actual);
const baseline=run(actual);
// FY26 equity statement shows issuance of 160 million common shares.
assert.equal(baseline.score,3);
assert.deepEqual(Array.from(baseline.flags,([,v])=>v),[true,true,false,false,true,false,false,false,false]);
assert.equal(run(actual,"").score,null);
assert.equal(run(actual,"no").score,4); // Counterfactual analyst choice.
near(Object.fromEntries(baseline.values)[accrual],17349/159202);
near(metric(baseline.cashChecks,accrual).now.value,100*17349/159202);
near(metric(baseline.cashChecks,accrual).prior.value,100*8791/88664.5);
assert.equal(JSON.stringify(actual),before);
const legacy=history();
for(const year of legacy) delete year.period_starts;
assert.equal(run(legacy).score,3);
const normalized=history();
for(const [i,id] of [1045810,"1045810",cik].entries()){
  normalized[i].cik=id;
  normalized[i].evidence.assets.cik=id;
}
assert.equal(run(normalized).score,3);
for(const check of [annualCashChecks,standalone]){
  assert.throws(()=>check(normalized,cutoff,[cik]));
  for(const years of [legacy,normalized]){
    const row=metric(check(years,cutoff,cik),accrual);
    near(row.now.value,100*17349/159202);
    near(row.prior.value,100*8791/88664.5);
  }
}
// A contradictory issuer invalidates that year's facts and the opening
// balance for the next year. Independent cells retain their original inputs.
for(const i of [0,1,2]){
  for(const id of ["0000000001",1,"0"," 1045810",null,false,[1045810],"00001045810"]){
    const rows=history();
    rows[i].cik=id;
    const unchanged=JSON.stringify(rows);
    assert.throws(()=>run(rows),/issuer/);
    for(const check of [annualCashChecks,standalone]){
      const table=check(rows,cutoff,cik), row=metric(table,accrual);
      assert.equal(row.now.value===null,i!==2);
      assert.equal(row.prior.value===null,i!==0);
      assert.equal(row.change,null);
      assert.equal(row.reason,"Issuer mismatch");
      assert.equal(metric(table,"Revenue").now.value===null,i===0);
      assert.equal(metric(table,"Revenue").prior.value===null,i===1);
      assert.equal(metric(table,"Revenue").change,null);
      assert.equal(metric(table,"Working capital").change===null,i!==2);
    }
    assert.equal(JSON.stringify(rows),unchanged);
  }
}
for(const patch of [{cik:[1045810]},{cik:"0000000001"},{form:"10-Q"},{currency:"EUR"},
    {unit:"shares"},{unit:null},{taxonomy:"ifrs-full"}]){
  const malformed=history();
  Object.assign(malformed[0].evidence.operating_cash,patch);
  for(const table of [run(malformed).cashChecks,annualCashChecks(malformed,cutoff,cik),standalone(malformed,cutoff,cik)]){
    assert.equal(metric(table,"Operating cash").now.value,null);
    assert.equal(metric(table,"Operating cash").prior.value,64089e6);
    assert.equal(metric(table,"Revenue").now.value,215938e6);
  }
}

for(const [index,offsets] of [["2025-01-26","2025-01-28"],["2024-01-28","2024-01-30"]].entries()){
  for(const day of offsets){
    // Every line agrees within the period. Only its opening balance reveals
    // the one-day gap or overlap. Exercise both retained representations.
    const rows=history(), year=rows[index];
    for(const key of flows){
      if(index===0) year.period_starts[key]=day;
      else {delete year.period_starts[key];year.evidence[key].start=day;}
    }
    const d=run(rows);
    assert.equal(d.score,null);
    assert.equal(flag(d,"Positive ROA"),index===0?null:true);
    for(const key of ["ROA improved","Gross margin improved","Asset turnover improved"])
      assert.equal(flag(d,key),null);
    assert.equal(flag(d,leverage),true);
    assert.equal(flag(d,"Positive operating cash"),true);
    assert.equal(Object.fromEntries(d.values)[accrual]===null,index===0);
    for(const table of [d.cashChecks,annualCashChecks(rows,cutoff,cik),standalone(rows,cutoff,cik)]){
      const item=metric(table,accrual);
      assert.equal(item.now.value===null,index===0);
      assert.equal(item.prior.value===null,index===1);
      assert.equal(item.change,null);
      assert.match(item.reason,/opening balance/);
      assert.equal(metric(table,"Revenue").change,null);
      assert.equal(metric(table,"Revenue").now.value,215938e6);
      assert.equal(metric(table,"Revenue").prior.value,130497e6);
      assert.equal(metric(table,"Working capital").now.value,93442e6);
      assert.ok(Number.isFinite(metric(table,"Current ratio").change));
    }
  }
  const rows=history();
  rows[index].values.debt_noncurrent=-1;
  const invalid=run(rows);
  assert.equal(invalid.score,null);
  assert.equal(flag(invalid,leverage),null);
  assert.equal(flag(invalid,"Positive ROA"),true);
  assert.ok(invalid.evidence.some(([end,key,value])=>end===ends[index] && key==="debt_noncurrent" && value===-1));
  near(Object.fromEntries(invalid.values)[accrual],17349/159202);
  rows[index].values.debt_noncurrent=0;
  assert.equal(flag(run(rows),leverage),index===0);
  assert.equal(run(rows).score,index===0?3:2);
}
const changed=history();
changed[0].period_starts.revenue="2025-01-28";
assert.equal(run(changed).score,null);
assert.equal(flag(run(changed),"Asset turnover improved"),null);
assert.equal(flag(run(changed),"Positive ROA"),true);
near(Object.fromEntries(run(changed).values)[accrual],17349/159202);
changed[0].period_starts.revenue=starts[0];
changed[1].evidence.revenue.tag="SalesRevenueNet";
assert.equal(run(changed).score,null);
assert.equal(flag(run(changed),"Gross margin improved"),null);
assert.equal(flag(run(changed),"Asset turnover improved"),null);
assert.equal(flag(run(changed),"ROA improved"),false);
console.log("NVIDIA FY26 3/9, accruals, opening balances, debt signs, issuer identity and standalone cash checks passed.");

for(const [patch,valid] of [[{},true],[{unit:"shares"},false],[{value:1},false],
    [{value:"125605000000"},false],[{start:null},false],[{form:null},false],[{cik:"1"},false]]){
  const data=history(), latest=data[0];
  Object.assign(latest.evidence.current_assets,{value:latest.values.current_assets,cik,form:"10-K",
    currency:"USD",unit:"USD",taxonomy:"us-gaap",end:latest.period_end},patch);
  for(const table of [annualCashChecks(data,cutoff,cik),standalone(data,cutoff,cik)]){
    assert.equal(metric(table,"Working capital").now.value,valid?93442e6:null);
    assert.equal(metric(table,"Current ratio").now.value,valid?125605/32163:null);
    assert.equal(metric(table,"Revenue").now.value,215938e6);
  }
  latest.annual_exclusions={current_assets:"conflicting_annual_observations"};
  assert.equal(metric(standalone(data,cutoff,cik),"Working capital").now.value,null);
}
