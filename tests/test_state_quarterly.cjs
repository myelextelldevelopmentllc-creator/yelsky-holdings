"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {stateQuarterly:read,stateRates:data,stateReleaseExport:csv}=vm.runInNewContext(
  fs.readFileSync("research/economic_accounts.js","utf8")+";({stateQuarterly,stateRates,stateReleaseExport})");
const cutoff="2026-12-20";
const get=(day=cutoff,metric="gdp",term="",order="high",input=data)=>read(cutoff,day,metric,term,order,input);
const empty=get("2026-04-08");
assert.equal(empty.releases.length,0);
assert.equal(empty.rows.length,0);
assert.equal(csv(empty).length,1);
const ids=new Set(data.map(r=>r[0]));
assert.equal(ids.size,52);
// BEA 26–19, 26–30 and 26–42. Count all states plus DC, excluding the US benchmark.
const checks=[
  ["2026-04-09",35,2,"ND",3.8,"DC",-8.3,48,"HI",41.5,"ND",-4,0.5,3.4],
  ["2026-06-25",47,1,"WA",4.5,"SD",-1.6,50,"ND",22.4,"HI",-23.9,2.1,3.4],
  ["2026-09-30",45,0,"NY",4,"WV",-2.3,50,"WI",6.4,"ND",-4.2,2.2,4.7]
];
for(const [i,[day,up,flat,hi,max,lo,min,upIncome,hiIncome,top,loIncome,bottom,us,usIncome]] of checks.entries()){
  const before=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
  const view=get(day),inc=get(day,"income");
  assert.equal(get(before).releases.length,i);
  assert.equal(view.releases.length,i+1);
  assert.equal(view.releases[i].date,day);
  assert.equal(view.rows.length,51);
  assert.equal(inc.rows.length,51);
  assert.equal(view.benchmark[i],us);
  assert.equal(inc.benchmark[i],usIncome);
  assert.equal(view.rows.filter(r=>r.values[i]>0).length,up);
  assert.equal(view.rows.filter(r=>r.values[i]===0).length,flat);
  assert.equal(inc.rows.filter(r=>r.values[i]>0).length,upIncome);
  for(const [r,code,v] of [[view.rows[0],hi,max],[view.rows.at(-1),lo,min],
    [inc.rows[0],hiIncome,top],[get(day,"income","","low").rows[0],loIncome,bottom]]){
    assert.equal(r.code,code);
    assert.equal(r.values[i],v);
  }
  for(const frame of [view,inc]){
    const out=csv(frame);
    assert.equal(out.length,1+51*(i+1));
    for(const row of out.slice(1)){
      assert.ok(row[7]<=day);
      assert.equal(row[6],Number((row[4]-row[5]).toFixed(1)));
      assert.match(row[8],frame===view?/#page=4$/:/#page=5$/);
    }
  }
}
assert.equal(get(cutoff,"gdp","in").rows.length,1);
assert.equal(get(cutoff,"gdp","in").rows[0].values[0],0);
assert.equal(get(cutoff,"income","Dakota").rows.length,2);
assert.equal(get(cutoff,"income","North Dakota").rows[0].gap,-8.9);
assert.equal(get(cutoff,"gdp"," WA ").rows[0].values.join(),"-0.4,4.5,0.6");
assert.equal(get(cutoff,"income","WA").rows[0].values.join(),"3.1,3.6,3.4");
assert.equal(get(cutoff,"gdp","","name").rows[0].code,"AL");
assert.equal(get(cutoff,"gdp","absent").rows.length,0);
assert.equal(get().releases[2].link,"https://www.bea.gov/sites/default/files/2026-09/gdp2q26-3rd.pdf#page=4");
assert.equal(get().benchmark[1],2.1); // Keep original June Q1 announcement even after the September revision.
for(const day of ["2026-12-21","2026-06-31","",null]) assert.throws(()=>get(day),/cutoff/);
assert.throws(()=>get(cutoff,"pce"),/measure/);
assert.throws(()=>get(cutoff,"gdp","","ratio"),/measure/);
const copy=()=>data.map(row=>[...row]);
const bad=input=>get(cutoff,"income","","high",input);
assert.throws(()=>bad(copy().slice(1)),/Incomplete/);
const dupe=copy();dupe[4]=dupe[3];
assert.throws(()=>bad(dupe),/coverage/);
for(const v of [NaN,Infinity,"1",null,-101,3.14]){
  const rows=copy();rows[23][7]=v;
  assert.throws(()=>bad(rows),/observation/);
  assert.equal(get("2026-06-25","income","","high",rows).releases.length,2);
}
