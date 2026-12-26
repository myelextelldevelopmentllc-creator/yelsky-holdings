"use strict";
const assert=require("node:assert/strict");
const {crewNotices,crewExport}=require("../research/relationship_review.js");
const end="2026-12-20", view=(opts,date=end)=>crewNotices(date,end,opts);
assert.equal(view({}).length,18);
assert.equal(view({},"2014-09-15").length,0);
assert.deepEqual(view({},"2014-09-16").map(r=>r.value),["4.2 billion","2.6 billion"]);
const sole=view({sole:true});
assert.deepEqual(sole.map(r=>[r.carrier,r.value,r.total]),[
  ["SpaceX","946 million","5.92 billion"],["SpaceX","1,436,438,446","4,927,306,350"]]);
assert.equal(view({carrier:"Boeing",sole:true}).length,0);
assert.equal(view({authority:"NASA OIG"},"2019-11-13").length,0);
assert.deepEqual(view({authority:"NASA OIG"},"2026-06-29").map(r=>r.basis),["Price premium"]);
assert.deepEqual(view({basis:"Orders"},"2026-06-30").map(r=>r.value),["3.7 billion","4.9 billion"]);
assert.equal(view({carrier:"SpaceX"},"2026-09-17")[0].basis,"Orders");
const [terms]=view({carrier:"Boeing",basis:"Terms"});
assert.equal(terms.value,null);
assert.match(terms.terms,/two options/);
assert.match(terms.terms,/certification/);
assert.equal(crewExport([terms])[1][3],"Not stated");
assert.equal(crewExport(sole).length,3);
assert.ok(view({}).every(r=>/^https:\/\/(www|oig)\.nasa\.gov\//.test(r.url)));
assert.equal(new Set(view({}).map(r=>r.url)).size,14);
for(const d of ["",null,"2026-02-29","2026-12-21"]) assert.throws(()=>view({},d));
for(const opt of [{carrier:"X"},{sole:"false"},{basis:"Spent"},{authority:"OIG"}]) assert.throws(()=>view(opt));

// A later release can confirm an earlier event. Only the release unlocks the source and terms.
const history=view({});
for(const r of history) {
  const prior=new Date(Date.parse(r.date)-86400000).toISOString().slice(0,10);
  assert.ok(!JSON.stringify(view({},prior)).includes(r.url));
  assert.ok(view({},r.date).some(x=>x.carrier===r.carrier && x.basis===r.basis && x.url===r.url));
  assert.throws(()=>crewExport([r],prior));
  assert.ok(r.published===r.date || (r.published==="2017-02" && r.date==="2017-03-01"));
  assert.ok(r.reference && r.terms);
  if(r.basis!=="Modification") assert.equal(r.total,null);
}
assert.deepEqual(view({basis:"Mission order"}).reverse().map(r=>[r.published,r.carrier,r.ordered,r.value]),[
  ["2015-05-27","Boeing",1,null],["2015-11-20","SpaceX",1,null],
  ["2015-12-18","Boeing",2,null],["2016-07-29","SpaceX",2,null],
  ["2017-02","SpaceX",6,null],["2017-02","Boeing",6,null]]);
assert.equal(view({basis:"Mission order"},"2017-02-28").length,4);
assert.equal(view({basis:"Mission order"},"2017-03-01").length,6);
assert.deepEqual(view({basis:"Certification"}).map(r=>[r.date,r.carrier,r.ordered]),[["2020-11-10","SpaceX",null]]);
assert.deepEqual(view({basis:"Modification"},"2022-05-31"),[]);
const [feb]=view({basis:"Modification"},"2022-06-01");
assert.match(feb.terms,/February 2022.*Crew-7.*Crew-9/);
assert.equal(feb.value,null);
const [intent]=view({basis:"Intent"});
assert.equal(intent.url,feb.url);
assert.deepEqual([intent.ordered,intent.total,intent.value,intent.sole],[null,null,null,false]);
assert.equal(view({sole:true},"2022-08-30").length,0);
assert.deepEqual(sole.map(r=>r.ordered),[17,14]);
assert.deepEqual([terms.ordered,terms.options],[4,2]);
assert.match(terms.terms,/Uncrewed Starliner-1.*three crew rotations.*certification.*success/);
assert.deepEqual(view({authority:"NASA OIG"}).map(r=>[r.basis,r.value,r.url.split("#")[1]]),[
  ["Orders","3.7 billion","page=10"],["Orders","4.9 billion","page=10"],
  ["Payment","17 million","page=26"],["Price premium","287.2 million","page=30"]]);
assert.ok(view({basis:"Orders"}).every(r=>r.terms.includes("April 2026")));
const [header,...receipt]=crewExport(history,end);
for(const [i,row] of receipt.entries()) {
  const r=history[i];
  assert.equal(row.length,header.length);
  assert.deepEqual(row.slice(7),[r.ordered,r.options,r.reference,r.date,end,r.authority,r.url]);
  assert.equal(row[0],r.published);
  if(r.basis==="Intent") assert.equal(row[5],"Sole-source intent");
}
