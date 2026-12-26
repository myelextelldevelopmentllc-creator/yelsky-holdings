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

// Report-packaged BEA state releases. The built-in old quarterly archive still
// works without a report packet, including all assertions above.
const test=require("node:test");
const {webcrypto}=require("node:crypto");
const {reviewedStateReleases:verify}=vm.runInNewContext(
  fs.readFileSync("research/economic_accounts.js","utf8")+";({reviewedStateReleases})",
  {structuredClone,TextEncoder,crypto:webcrypto});
const book=JSON.parse(fs.readFileSync("research/state_releases.json","utf8"));
const asOf="2026-12-25";
const run=(measure,day="2026-12-24",clock="23:59",scope="",order="high",ref="US")=>
  read(asOf,day,measure,scope,order,data,book,clock,ref);

test("eligible report prefixes and exact issue evidence",async()=>{
  for(const [i,entry] of book.entries()){
    const stamp=entry.published.slice(0,10),before=book.slice(0,i);
    assert.equal((await verify(before,stamp)).length,i);
    await assert.rejects(verify(book,stamp),/BEA/);
  }
  const original=structuredClone(book),copy=await verify(original,asOf);
  original[0].rows[0][2]=0;
  assert.equal(copy[0].rows[0][2],2.9);
  const reversed=book.map(r=>Object.fromEntries(Object.entries(r).reverse()));
  assert.equal((await verify(reversed,asOf)).length,3);
  for(const bad of [null,false,[],{},[...book].reverse(),[...book,book[0]],[book[0],book[0],book[2]]])
    await assert.rejects(verify(bad,asOf),/BEA/);
  for(const change of [
    a=>a[1].rows[8][2]=null,a=>a[0].rows[4][1]=false,a=>a[0].columns.reverse(),
    a=>a[2].rows[3][0]="DC",a=>a[1].rows[5][3]=111.2,a=>a[2].rows.pop(),
    a=>a[0].metro="",a=>a[2].published="2026-12-23T08:29-05:00",
    a=>a[0].source="https://example.invalid",a=>a[1].revisions.realIncome="2020–2024"
  ]){
    const changed=structuredClone(book);change(changed);
    await assert.rejects(verify(changed,asOf),/BEA/);
  }
});

test("all six 08:30 Eastern releases, midnight cap and DST gap",()=>{
  for(const [measure,dates] of [
    ["gdp",["04-09","06-25","09-30","12-23"]],["income",["04-09","06-25","09-30","12-23"]],
    ["realPce",["02-19","12-10"]],["realIncome",["02-19","12-10"]],["rpp",["02-19","12-10"]]
  ]){
    for(const [i,d] of dates.entries()){
      const day="2026-"+d;
      const prior=run(measure,day,"08:29"),at=run(measure,day,"08:30");
      assert.equal(prior.releases.length,i);
      assert.equal(at.releases.length,i+1);
      assert.equal(at.releases[i].published,day+"T08:30"+(["02","12"].includes(d.slice(0,2))?"-05:00":"-04:00"));
      assert.equal(read(day,day,measure,"","high",data,book,"00:00").releases.length,i);
      assert.ok(!JSON.stringify(csv(prior)).includes(at.releases[i].source));
      assert.ok(!JSON.stringify(prior.notes).includes(at.releases[i].issue));
    }
  }
  assert.equal(run("gdp",asOf,"00:00").releases.length,4);
  for(const [date,clock] of [[asOf,"00:01"],["2026-03-08","02:30"],["2026-03-09","02:60"],
    ["2026-02-30","12:00"],["2026-02-19",""],["2026-02-19","8:30"],["2026-02-19","24:00"]])
    assert.throws(()=>run("gdp",date,clock),/cutoff|daylight/);
  assert.throws(()=>run("__proto__"),/measure/);
  assert.throws(()=>run("rpp",undefined,undefined,"","name","XX"),/comparison/);
  assert.equal(run("realPce","2026-03-08","03:00").releases.length,1);
  assert.equal(run("gdp",undefined,undefined,"KS").rows[0].gap,-3);
  assert.equal(run("income",undefined,undefined,"KS").rows[0].gap,-4.2);
  assert.equal(run("rpp",undefined,undefined,"IA","name","CA").rows[0].gap,-10.4);
  assert.match(run("realIncome").notes[1].label,/2021–2024.*2009–2024/);
  assert.match(run("realIncome").notes[2].label,/discontinued.*portions/);
  assert.match(run("income").notes.at(-1).label,/2026 Q1 and Q2/);
  assert.match(run("gdp").notes[0].label,/2\.5%.*2\.1%/);
});

test("published benchmarks, range, signs, code mapping and CSV parity",()=>{
  for(const [issue,key,us,hi,max,lo,min,up,flat,page] of [
    [0,"realPce",2.9,"MA",5.3,"MT",-0.2,49,1,1],
    [0,"realIncome",2.9,"CA",5.5,"ND",-2.2,47,0,2],
    [0,"rpp",100,"CA",110.7,"AR",86.9,17,2,3],
    [1,"realPce",2.6,"FL",5.6,"NE",-0.1,48,1,1],
    [1,"realIncome",2.5,"WV",5.7,"IA",-0.6,48,0,2],
    [1,"rpp",100,"CA",111.3,"AR",86.1,18,0,3],
    [2,"gdp",4.3,"ND",8.8,"KS",1.3,51,0,4],
    [2,"income",4.3,"SC",6.8,"KS",0.1,51,0,5]
  ]){
    const r=book[issue],day=r.published.slice(0,10),v=run(key,day,"08:30");
    const delta=key==="rpp"?100:0,lines=csv(v),last=v.releases.length-1;
    assert.equal(v.benchmark[last],us);
    assert.equal(v.rows.length,51);
    assert.equal(v.rows[0].code,hi);
    assert.equal(v.rows[0].values[last],max);
    assert.equal(run(key,day,"08:30","","low").rows[0].code,lo);
    assert.equal(v.rows.at(-1).values[last],min);
    assert.equal(v.rows.filter(o=>o.values[last]>delta).length,up);
    assert.equal(v.rows.filter(o=>o.values[last]===delta).length,flat);
    assert.equal(lines.length,1+51*(last+1));
    for(const row of lines.slice(1)){
      assert.equal(row.length,lines[0].length);
      assert.equal(row[6],Number((row[4]-row[5]).toFixed(1)));
      assert.equal(row[11],day+"T08:30");
      assert.equal(row[12],asOf);
      if(row[3]!==r.period)continue;
      const entry=r.rows.find(o=>o[0]===row[0]);
      assert.equal(row[4],entry[r.columns.indexOf(key)+1]);
      assert.equal(row[5],us);
      assert.equal(row[8],r.source+"#page="+page);
      assert.equal(row[9],r.issue);
      assert.equal(row[10],r.published);
      assert.match(row[13],key==="rpp"?/100 each year/:issue===2?/SAAR/:/real total/);
    }
  }
  const dc=run("realIncome",undefined,undefined,"DC");
  assert.equal(dc.rows[0].values.join(),"4.6,2.5");
  assert.equal(run("realPce",undefined,undefined,"SD").rows[0].values[1],0);
  assert.equal(run("rpp",undefined,undefined,"KY").rows[0].values.join(),"90.2,90.8");
});

test("all two-state same-year price comparisons use the selected reference and year",()=>{
  for(const [reference] of data){
    const view=run("rpp",undefined,undefined,"","high",reference);
    const exported=csv(view);
    for(const row of exported.slice(1)){
      const year=String(row[3]),r=book.find(o=>o.period===year);
      const price=r.rows.find(o=>o[0]===reference)[3];
      assert.equal(row.at(-3),reference);
      assert.equal(row.at(-2),price);
      const exact=100*(row[4]/price-1);
      assert.ok(Math.abs(row.at(-1)-exact)<=0.05000001);
      assert.equal(row.at(-1),view.rows.find(o=>o.code===row[0]).relative[year==="2024"?0:1]);
    }
  }
});
