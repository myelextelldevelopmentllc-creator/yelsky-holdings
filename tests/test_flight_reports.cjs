const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/global_economy.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";"+ "globalRelease");
const p={permitted:true,aggregate:true,source:"Fixture",basis:"Reported",edition:"v1"};
const row={month:"2025-01",published:"2025-02-02",known:"2025-02-03",citation:"Test"};
const batch=(mode,unit,rows,through="2025-03-01",extra={})=>run({...p,mode,unit,rows,...extra},through,new Set());
const r={...row,id:"A",public:true,registration:"Example",carrier:"Carrier",aircraftType:"Type",date:"2025-01-31",
  observed:"2025-01-31T10:00Z",altitudeFt:10000,altitudeBasis:"Geometric",speedKt:0,trackDeg:0};
const calc=v=>batch("Flight archive","ft / kt / deg",[{...r,...v}],undefined,{commercialOnly:true}).rows;
assert.equal(calc({})[0][7],0);
assert.equal(calc({speedKt:null})[0][6],null);
for(const v of [{trackDeg:360},{speedKt:-1},{observed:"2025-02-01T00:00Z"},{public:false},{date:row.published}])
  assert.throws(()=>calc(v));
console.log("Commercial aircraft types, altitude basis, speed, track bounds and delayed dates passed.");
