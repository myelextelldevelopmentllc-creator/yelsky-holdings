const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/global_economy.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";"+ "globalRelease");
const p={permitted:true,aggregate:true,source:"Fixture",basis:"Reported",edition:"v1"};
const row={month:"2025-01",published:"2025-02-02",known:"2025-02-03",citation:"Test"};
const batch=(mode,unit,rows,through="2025-03-01",extra={})=>run({...p,mode,unit,rows,...extra},through,new Set());
const f={...row,transport:"Aviation",region:"R",fuel:"Jet",boundary:"Operations",activity:1000000,
  low:1000,estimate:1100,high:1200,kgCO2ePerKg:3,factorSource:"Test",factorPublished:"2024-12-01",
  assumption:"Test",interval:"Scenario"};
const calc=changes=>batch("Transport fuel","passenger-km",[{...f,...changes}]).rows[0];
assert.equal(calc({}).slice(11,14).join("|"),"3|3.3|3.6");
assert.equal(calc({activity:0})[12],null);
assert.throws(()=>calc({factorPublished:"2025-02-05"}),/bounds/);
assert.throws(()=>calc({high:900}),/bounds/);
assert.throws(()=>calc({kgCO2ePerKg:-1}),/bounds/);
assert.throws(()=>batch("Transport fuel","passengers",[f]),/units/);
console.log("Fuel intervals, dated factor evidence, emissions units and missing intensity passed.");
