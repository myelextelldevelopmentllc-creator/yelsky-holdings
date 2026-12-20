"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {history,exportRows}=vm.runInNewContext(fs.readFileSync("research/connected.js","utf8")+
  ";({history:graduateHistory,exportRows:graduateExport})");
const get=(measure="earnings",term="",years="all",day="2020-07-29")=>history("2026-12-20",day,measure,term,years);
assert.equal(get(undefined,"","all","2020-07-28"),null);
const pay=get(),flows=get("destination");
assert.equal(pay.context.join("|"),"University of Texas at Austin|Baccalaureate|2004–2006");
assert.equal(pay.units,"2016 USD");
assert.equal(pay.metric,"Median annual earnings");
assert.equal(pay.rows.length,2);
assert.equal(pay.rows[0].slice(1).join(),"47846,60665,92632");
assert.equal(pay.rows[1].slice(1).join(),"34372,49711,62116");
assert.equal(get("earnings"," PSYCH ","5").rows[0][1],49711);
assert.equal(get("earnings","no match").rows.length,0);
assert.equal(flows.rows.length,10);
assert.equal(flows.rows[0].join(),"Texas,80,75,73");
assert.equal(flows.rows[1].join(),"Pacific,6,7,9");
assert.equal(flows.rows.at(-1).join(),"New England,0,1,1");
assert.equal(get("destination","New England","1").rows[0][1],0);
for(const [i,year] of ["1","5","10"].entries()){
  const subset=get("destination","",year);
  assert.equal(subset.rows.length,10);
  assert.equal(subset.columns.length,1);
  assert.equal(subset.columns[0].year,Number(year));
  for(const [j,row] of subset.rows.entries()){
    assert.equal(row.length,2);
    assert.equal(row[1],flows.rows[j][i+1]);
    assert.ok(Number.isInteger(row[1]) && row[1]>=0 && row[1]<=100);
  }
  assert.equal(subset.rows.reduce((sum,r)=>sum+r[1],0),100);
}
for(const view of [pay,flows,get("earnings","business","10"),get("destination","south","5")]){
  const table=exportRows(view);
  assert.equal(table.length,1+view.rows.length*view.columns.length);
  for(const row of table.slice(1)){
    assert.equal(row.length,10);
    assert.equal(row[2],"2004–2006");
    assert.equal(row[7],view.units);
    assert.equal(row[8],view.known);
    assert.match(row[9],/^https:\/\/demographics\.texas\.gov\//);
    assert.ok(row[9].endsWith("#page="+(view.earnings?17:18+[1,5,10].indexOf(row[4]))));
    assert.equal(typeof row[6],"number");
  }
}
for(const day of ["2026-12-21","2020-02-30","",null]) assert.throws(()=>get("earnings","","all",day),/cutoff/);
assert.throws(()=>get("count"),/published/);
assert.throws(()=>get("destination","","2"),/horizon/);
assert.throws(()=>get("earnings",[]),/outcome/);
assert.equal(exportRows(get("earnings","pacific")).length,1);
