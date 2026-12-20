"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const {reportedDependencies:read,dependencyCSV:csv}=require("../research/relationship_review.js");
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
assert.ok(exportRows.every(r=>r.length===18));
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
