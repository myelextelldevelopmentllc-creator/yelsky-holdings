const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/indicators.js","utf8");
const {clean,windowFor,compare}=vm.runInNewContext(src+
  ";({clean:publicSeriesSnapshot,windowFor:publicMacroWindow,compare:compareMacroPeriods})");
const checked="2025-04-17T00:00:00Z",today="2025-04-17";
const ref={release:"2025-04-10",points:[["2025-01",15],["2025-02",16]]};
const read=(raw,stamp=checked,now=today)=>clean(raw,stamp,now,ref);
const unsafe={t10y:[["2025-02-30",99]],gas:[["2025-04-18",2]],power:[["2099-99",999]],
  home:[["2023",240000]],population:[["2024",1200]],cme:[["2025-04-16",1.2]],privateDetails:[["2025-03",88]],
  unemployment:[["2025-04",4]],cityPower:[["2025-04",0.15]],m2:[["2025-01",1],["2025-01",1]]};
const valid={t3m:[["2025-04-16",-1]],wti:[["2025-04-16",0]],
  payroll:[["2025-03",0]],gdp:[["2025Q1",-0.5]],quitsRate:[["2025-03",1.2]]};
const raw={...unsafe,...valid},before=JSON.stringify(raw);
const result=read(raw);
assert.deepEqual(Object.keys(result.series).sort(),Object.keys(valid).sort());
assert.equal(result.power.reference,true);
assert.equal(result.power.rows,ref.points);
assert.equal(JSON.stringify(raw),before);
for(const id of Object.keys(unsafe)) assert.equal(result.series[id],undefined);
for(const id of Object.keys(valid)) assert.equal(result.series[id],valid[id]);
for(const stamp of ["2025-02-29T00:00:00Z","2099-01-01T00:00:00Z","2025-04-17",null,0])
  assert.throws(()=>read(valid,stamp),/Invalid public/);
for(const value of [null,[],"failed",false]) assert.throws(()=>read(value),/Invalid public/);
for(const key of ["units","income","home","rent","population"]) {
  for(const rows of [[["2024",0]],[["2024",-1]],[["2024",1.5]],[["2024","22"]],[["2025",1]],
      [["2024",1],["2024",1]]])
    assert.equal(read({[key]:rows},"2026-01-29T00:00:00Z","2026-01-29").series[key],undefined);
  const dataset={[key]:[["2024",12]]};
  const assess=(receipt,asOf,day="2026-12-20")=>
    clean(dataset,receipt+"T12:00:00Z",day,ref,asOf).series[key];
  for(const receipt of ["2024-12-31","2025-01-01","2025-04-17","2026-01-28"])
    assert.equal(assess(receipt,"2026-12-20"),undefined);
  for(const invalid of ["2025-01-01","2026-01-28","2026-02-30",null,{},1,"2026-1-30"])
    assert.equal(assess("2026-02-01",invalid),undefined);
  assert.equal(assess("2026-01-29","2026-01-29","2026-01-28"),undefined);
  for(const day of ["2026-01-29","2026-01-30","2026-12-19"])
    assert.equal(assess(day,day,day),dataset[key]);
  assert.equal(assess("2026-01-30","2026-01-29"),dataset[key]);
}
for(const rows of [[["2025-04-17",1]],[["2025-04-31",1]],[["2025-02-29",0]],[["2025-03-02",-1]],
  [["2025-04-11",2],["2025-04-16",1]]]) assert.equal(read({cme:rows}).series.cme,undefined);
assert.equal(read({cme:[["2025-04-16",0]]}).series.cme[0][1],0);
const prior=read({power:[["2024-12",13]]});
assert.equal(prior.power.reference,true);
assert.equal(prior.series.power,undefined);
const pre=read({power:[["2024-12",13]]},"2025-04-09T00:00:00Z","2025-04-09");
assert.equal(pre.power.reference,false);
assert.equal(pre.series.power[0][1],13);
for(const [id,unit] of [["m2","billion USD"],["power","cents per kWh"],["cityPower","USD per kWh"]]) {
  for(const invalid of [0,-1,Infinity,NaN,null,"0.50"])
    assert.equal(read({[id]:[["2025-03",invalid]]}).series[id],undefined);
  const entries=[["2025-01",1.1],["2025-03",1.25]];
  const series=read({[id]:entries}).series;
  assert.equal(series[id],entries);
  const change=compare(windowFor(id,entries,checked),0,1);
  assert.equal(change.unit,unit);
  assert.equal(change.change,0.15);
  assert.deepEqual(Array.from(change.missing),["2025-02"]);
}
assert.equal(read({power:[["2025-03",1000]]}).series.power,undefined);
assert.equal(read({power:[["2025-02",16]]}).power.reference,false);
console.log("Connection and Macro series validation, dated electricity, ACS and DONKI boundaries passed.");
