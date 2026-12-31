const assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs");
class Clock extends Date {static now(){return Date.parse("2026-12-31T23:59:59Z");}}
const view=vm.runInNewContext(fs.readFileSync("research/indicators.js","utf8")+";indicatorReceiptView",{Date:Clock});
const receipt="2026-12-31T20:14:17+00:00",today="2026-12-31";
const raw={t10y:[["2026-12-29",3.75]],wti:[["2026-12-29",70]],cme:[["2026-12-30",40]],
  CPI:[["2026-11",125]],payroll:[["2026-11",143]],rent:[["2024",950]],power:[["2026-11",18]]};
const read=(date,historical=true,when=receipt,packet=raw)=>view(packet,when,today,date,historical);
for(const day of ["2026-11-23","2026-11-24","2026-12-21","2026-12-22","2026-12-30"]){
  const r=read(day);
  assert.equal(r.excluded,true);
  assert.deepEqual(Object.keys(r.series),[]);
  assert.equal(r.table?.release,day<"2026-11-24"?undefined:day<"2026-12-22"?"2026-11-24":"2026-12-22");
  assert.equal(r.power.rows.length,r.table?.points.length??0);
}
const current=read(today);
assert.equal(current.excluded,false);
assert.deepEqual(Object.keys(current.series).sort(),Object.keys(raw).sort());
assert.equal(read("2026-12-21",false).series.t10y,raw.t10y);
assert.equal(read("2026-12-21",false).table.release,"2026-12-22");
for(const date of [undefined,null,"","2026-02-29","2027-01-01","2026-12-20T00:00Z"])
  assert.throws(()=>read(date));
assert.throws(()=>read("2026-11-23",true,"2026-12-32"));
const revised=read("2026-12-22",true,"2026-12-18T16:00:00Z",{power:[["2026-10",18.18]]});
assert.equal(revised.power.reference,true);
assert.equal(revised.power.rows.at(-1)[1],18.64);
assert.equal(revised.series.power,undefined);
assert.equal(read(today,true,receipt,{power:[["2026-10",18.66]]}).power.reference,false);
console.log("Linked public receipt cutoff, current view, invalid dates and separate EIA release boundaries passed.");
