"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {issuerReturnDrivers:drivers,issuerReturnChanges:changes}=vm.runInNewContext(
  fs.readFileSync("research/terminal.js","utf8")+";({issuerReturnDrivers,issuerReturnChanges})");
// Microsoft FY2026 and FY2025 Forms 10-K. USD millions.
const data=[
  [2026,133749,331839,758376,442387,"0001193125-26-323660","2026-07-29"],
  [2025,101832,281724,619003,343479,"0000950170-25-100235","2025-07-30"],
  [2024,null,null,512163,268477,"0000950170-25-100235","2025-07-30"]
];
function history(){
  const tags=["NetIncomeLoss","RevenueFromContractWithCustomerExcludingAssessedTax","Assets","StockholdersEquity"];
  return data.map(([year,profit,sales,assets,equity,accession,filed])=>({
    period:year+"-06-30",prior:(year-1)+"-06-30",lines:["net_income","revenue","assets","equity"].map((key,i)=>({
      key,tag:tags[i],value:[profit,sales,assets,equity][i],accession,filed,
      url:"https://www.sec.gov/Archives/edgar/data/789019/"+accession.replaceAll("-","")+"/"+accession+"-index.htm"
    }))
  }));
}
const near=(a,b)=>assert.ok(Number.isFinite(a) && Math.abs(a-b)<1e-9);
const sample=drivers(history()), result=changes(sample);
near(sample[0].roe,34.03862745048138);
near(sample[1].roe,33.280824111537434);
near(result[0].delta,0.757803338943944);
near(result[0].margin,3.6700890688530623);
near(result[0].turnover,-1.119381719077094);
near(result[0].multiplier,-1.7929040108320242);
assert.ok(result[1].reason);
assert.equal(changes([]).length,0);
assert.equal(changes([sample[0]]).length,0);
for(const adjust of [x=>x[0].inputs[4].value++,x=>x[0].inputs[5].filed="2026-01-01",x=>x[1].period="2024-06-30",
  x=>x[0].inputs[1].tag="Revenues",x=>x[1].roe++,x=>x[0].turnover=NaN,x=>x[0].inputs.pop()]){
  const copy=drivers(history());
  adjust(copy);
  assert.ok(changes(copy)[0].reason);
}
// Independently enumerate all paths, including flat factors, losses and gains.
for(const profit of [-100000,0,101832,133749]) for(const eq of [110000,442387,900000]){
  const h=history();
  h[0].lines[0].value=profit;
  h[0].lines[3].value=eq;
  const d=drivers(h),r=changes(d)[0], keys=["margin","turnover","multiplier"], parts=[0,0,0];
  for(const order of ["012","021","102","120","201","210"]){
    const start=keys.map(k=>d[1][k]);
    for(const i of order){
      const previous=start[0]*start[1]*start[2];
      start[i]=d[0][keys[i]];
      parts[i]+=(start[0]*start[1]*start[2]-previous)/6;
    }
  }
  keys.forEach((key,i)=>near(r[key],parts[i]));
  near(r.margin+r.turnover+r.multiplier,r.delta);
}
