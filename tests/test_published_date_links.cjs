"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const code=fs.readFileSync("research/terminal_shell.js","utf8");
const log=[];
const {publishedBoundaries:bounds,linkPublishedField:link,linkedFilingDates:sec}=vm.runInNewContext(
  code+";({publishedBoundaries,linkPublishedField,linkedFilingDates})",{
    tn:()=>({remove:()=>log.push("removed")}),Event:class {constructor(type,options){this.type=type;this.bubbles=options.bubbles;}}
  });
for(const day of ["1900-01-01","2024-02-29","2026-10-28","2026-12-20"]){
  const result=bounds(day,"2026-12-20");
  assert.equal(result.date,day);
  assert.equal(result["datetime-local"],day+"T23:59");
}
assert.equal(sec("2026-10-28","2026-12-20").before,"2026-10-29");
assert.throws(()=>sec("2026-12-20","2026-12-20"));
for(const day of [null,false,"","1899-12-31","2026-02-29","2026-7-31","2026-12-21","2026-10-28T00:00","2024-02-29Z"]){
  assert.throws(()=>bounds(day,"2026-12-20"));
  assert.throws(()=>bounds("2023-01-01",day==="2026-12-21"?"2026-12-32":day));
}
const reset={disabled:false};
const original="2026-12-19T08:31";
const quarter={value:"Q3",options:[{value:"Q3"}],dispatchEvent(e){log.push(e.type+" "+this.value);}};
const field={value:original,readOnly:false,after(){log.push("hint");},dispatchEvent(e){
  log.push(e.type+" "+this.value);
  assert.ok(e.bubbles);
  quarter.value="Q1";
}};
const clock=link(field,[quarter],reset);
assert.ok(reset.disabled);
assert.ok(field.readOnly);
clock.apply("2024-02-29T23:59");
clock.apply("2024-02-29T23:59");
assert.equal(field.value,"2024-02-29T23:59");
clock.apply("2026-09-01T23:59");
clock.restore();
assert.equal(field.value,original);
assert.equal(quarter.value,"Q3");
assert.equal(reset.disabled,false);
assert.equal(field.readOnly,false);
assert.deepEqual(log,["hint","input 2024-02-29T23:59","input 2026-09-01T23:59","removed","input "+original,"change Q3"]);
field.readOnly=true;
reset.disabled=true;
link(field,[],reset).restore();
assert.ok(reset.disabled);
assert.ok(field.readOnly);

// A closed FX panel has no options yet. During a historical cutoff the
// renderer retains the prior observation whenever it is still eligible.
const newest="ECB-2026-12-18", historical="H10-2026-10-23";
const source={value:"",options:[],dispatchEvent(e){assert.equal(e.type,"change");}};
const cutoff={value:"2026-12-20",readOnly:false,after(){},dispatchEvent(e){
  assert.equal(e.type,"input");
  const editions=this.value==="2026-12-20"?[newest,historical]:[historical];
  source.options=editions.map(value=>({value}));
  if(!editions.includes(source.value)) source.value=editions[0];
}};
const cold=link(cutoff,[source]);
cold.apply("2026-10-28");
assert.equal(source.value,historical);
cold.restore();
assert.equal(source.value,newest);
source.value=historical;
const warm=link(cutoff,[source]);
warm.apply("2026-10-27");
warm.restore();
assert.equal(source.value,historical);
