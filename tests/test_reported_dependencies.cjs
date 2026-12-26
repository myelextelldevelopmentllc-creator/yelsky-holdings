"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const {reportedDependencies:read,dependencyCSV:csv,governmentComparisons:compare}=require("../research/relationship_review.js");
const documents=JSON.parse(fs.readFileSync("research/reported_dependencies.json","utf8"));
const report="2026-12-20";
const select=(day=report)=>read(documents,day,report);
assert.equal(documents.length,8);
const all=select();
assert.equal(all.length,13);
assert.equal(new Set(all.map(x=>x.cik)).size,6);
assert.equal(select("2024-10-24").length,0);
assert.equal(select("2024-10-25").length,1);
assert.equal(select("2026-02-13").length,7);
assert.equal(select("2026-02-14").length,11);
assert.equal(select("2026-03-26").length,12);
for(const row of all){
  assert.ok(row.filed<report);
  assert.ok(row.end<=row.filed);
  assert.equal(row.index,"https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+
    row.accession.replaceAll("-","")+"/"+row.accession+"-index.htm");
}
const noc=all.filter(r=>r.cik==="0001133421");
assert.equal(noc[0].percent,84);
assert.equal(noc[0].calculated,3518300/41954);
assert.equal(noc[0].check,false);
assert.equal(noc[1].percent,87);
assert.equal(noc[1].calculated,3543600/41033);
assert.equal(noc[1].check,true);
assert.equal(all.filter(r=>r.check).length,1);
const wesco=all.filter(r=>r.cik==="0000929008");
assert.deepEqual(wesco.filter(r=>r.metric==="procurement").map(r=>[r.precision,r.percent]),
  [["approximate",32],["ceiling",6]]);
assert.deepEqual(wesco.filter(r=>r.metric==="revenue").map(r=>[r.precision,r.percent]),
  [["approximate",15],["ceiling",5]]);
assert.equal(all.find(r=>r.cik==="0001417663").percent,26);
assert.equal(all.find(r=>r.cik==="0000015615").percent,34);
assert.deepEqual(all.filter(r=>r.cik==="0000936468").map(r=>r.percent),[72,63,73,65]);
const exportRows=csv(noc,report);
assert.equal(exportRows.length,3);
assert.equal(exportRows[2][12],"Review");
assert.equal(exportRows[2][10],41033);
assert.ok(exportRows.every(r=>r.length===35));
assert.ok(csv(wesco,report).every(r=>r.length===18));
for(const date of ["",null,"2026-02-30","2026-12-21","2025-04-31"]) assert.throws(()=>select(date));
assert.throws(()=>read(documents,report,"2026-03-26"));
assert.throws(()=>read([documents[0],documents[0]],report,report));
for(const patch of [{document:"../x.htm"},{cik:"0"},{accession:"bad"},{form:"10-Q"},
  {filed:"2000-01-01"},{end:"2025-02-29"},{issuer:"=1+1"},{observations:[]}]){
  assert.throws(()=>read([{...documents[0],...patch}],report,report));
}
for(const patch of [{percent:"6"},{percent:-1},{percent:101},{scope:""},{precision:"estimate"},
  {total:0},{part:null},{unit:"EUR"},{metric:"contract"},{part:42000,total:41033,unit:"USD millions"}]){
  const record=documents[2];
  assert.throws(()=>read([{...record,observations:[{...record.observations[0],...patch}]}],report,report));
}

// Ratios use the disclosed amounts without rounding either year first.
// Filed shares and calculated ratios stay independent when they diverge.
const summary=compare(all);
assert.equal(summary.size,6);
const [current,prior]=noc, change=summary.get(current);
assert.equal(change.prior,prior);
assert.equal(change.filedChange,-3);
assert.equal(change.ratioChange,3518300/41954-3543600/41033);
assert.notEqual(change.ratioChange,-2.5);
assert.equal(change.partChange,-253);
assert.equal(change.totalChange,921);
assert.equal(change.prior.check,true);
assert.equal(change.residual,null);
assert.equal(summary.get(prior).prior,null);
assert.deepEqual(compare([...all].reverse()).get(current),change);
assert.equal(compare([current]).get(current).filedChange,null);
assert.deepEqual(exportRows[1].slice(19),["2024-12-31","2025-01-30",prior.accession,prior.url,prior.index,
  prior.basis,"reported",87,prior.calculated,"Review",-3,change.ratioChange,-253,921,null,null]);
assert.equal(csv([current],report)[1][29],null);
assert.throws(()=>csv(noc,current.filed));
assert.throws(()=>csv([],null));
const gov=all.filter(x=>x.metric==="government");
assert.ok(csv(all,report).every(r=>r.length===35));
for (const r of gov) {
  assert.equal(select(r.filed).some(x=>x.accession===r.accession),false);
  const earlier=JSON.stringify(csv(select(r.filed),r.filed));
  assert(!earlier.includes(r.accession));
  assert(!earlier.includes(r.url));
  assert(!earlier.includes(r.index));
  const next=new Date(Date.parse(r.filed)+86400000).toISOString().slice(0,10);
  assert(select(next).some(x=>x.accession===r.accession));
}
const lockheed=gov.filter(x=>x.cik==="0000936468");
assert.deepEqual(lockheed.map(x=>summary.get(x).residual),[9,null,8,null]);
assert.deepEqual(lockheed.map(x=>summary.get(x).defense),[63,null,65,null]);
assert.deepEqual(lockheed.map(x=>summary.get(x).filedChange),[null,null,null,null]);
assert.deepEqual(lockheed.slice(0,2).map(r=>summary.get(r).status),["Denominator label changed","Denominator label changed"]);
assert.deepEqual(lockheed.slice(0,2).map(r=>summary.get(r).prior.percent),[73,65]);
const [parent,child]=lockheed;
for(const patch of [{percent:99},{basis:"Other sales"},{accession:prior.accession},{cik:prior.cik},
  {end:"2025-12-30"},{metric:"revenue"},{scope:"Other group"},{precision:"ceiling"}]) {
  assert.equal(compare([parent,{...child,...patch}]).get(parent).residual,null);
}
for(const patch of [{cik:parent.cik},{end:"2023-12-31"},{end:"2024-12-30"},{metric:"procurement"},
  {scope:"Direct customers"},{basis:"Total sales"},{precision:"approximate"},{filed:current.filed}]) {
  const test=compare([current,{...prior,...patch}]).get(current);
  assert.equal(test.filedChange,null);
  assert.equal(test.ratioChange,null);
}
for(const duplicate of [prior,current]) {
  const test=compare([current,prior,{...duplicate,accession:"0000001234-25-000001"}]).get(current);
  assert.equal(test.prior,null);
  assert.equal(test.filedChange,null);
  assert.match(test.status,/Multiple/);
}
const noRevenue=compare([current,{...prior,part:undefined,total:undefined,calculated:null}]).get(current);
assert.equal(noRevenue.filedChange,-3);
assert.equal(noRevenue.ratioChange,null);
assert.equal(noRevenue.partChange,null);
const stable=compare([current,{...prior,percent:84,part:35183,total:41954,calculated:current.calculated}]).get(current);
assert.deepEqual([stable.filedChange,stable.ratioChange,stable.partChange,stable.totalChange],[0,0,0,0]);
