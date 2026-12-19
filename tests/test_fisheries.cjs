const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/global_economy.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";"+ "globalRelease");
const p={permitted:true,aggregate:true,source:"Fixture",basis:"Reported",edition:"v1"};
const row={month:"2025-01",published:"2025-02-02",known:"2025-02-03",citation:"Test"};
const batch=(mode,unit,rows,through="2025-03-01",extra={})=>run({...p,mode,unit,rows,...extra},through,new Set(["USA"]));
const a={...row,jurisdiction:"Test",zone:"A",zoneVersion:"2024",flag:"B",gear:"G",coarse:true,protected:true,
  areaKm2:400,method:"Model",low:60,estimate:80,high:100,authority:"Authority",authorizations:7};
const x=batch("Fishing effort","hours",[a,{...a,gear:"F",estimate:80}]).rows[0];
assert.equal(x[9],50);assert.equal(x[10],0.2);
assert.throws(()=>batch("Fishing effort","hours",[{...a,coarse:false}]),/bounds/);
const b={...row,year:"2024",country:"USA",species:"Group",series:"Landings",weight:"Landed",
  suppressed:false,tonnes:15,currency:"USD",value:600};
assert.equal(batch("Seafood","tonnes",[b]).rows[0][9],40);
assert.throws(()=>batch("Seafood","tonnes",[{...b,suppressed:true}]),/suppression/);
for(const series of ["Capture","Aquaculture"]) {
  const production={...b,series,weight:"Live",value:null};
  assert.equal(batch("Seafood","tonnes",[production]).rows[0][9],null);
}
const c={...row,issuer:"X",region:"R",species:"G",disclosed:"2025-02-01",disclosure:"Filing",
  regionTonnes:30,issuerTonnes:40,production:120,productionBasis:"Live"};
assert.equal(batch("Sourcing","tonnes",[c]).rows[0][8],75);
assert.throws(()=>batch("Sourcing","tonnes",[c,{...c,region:"Q"}]),/Reconcile/);
console.log("Effort mix, coarse area, aggregate authorizations, production basis, suppression and region shares passed.");
