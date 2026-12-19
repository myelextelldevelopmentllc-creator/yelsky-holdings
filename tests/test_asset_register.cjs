const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/global_economy.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";"+ "globalRelease");
const p={permitted:true,aggregate:true,source:"Fixture",basis:"Reported",edition:"v1"};
const row={month:"2025-01",published:"2025-02-02",known:"2025-02-03",citation:"Test"};
const batch=(mode,unit,rows,through="2025-03-01",extra={})=>run({...p,mode,unit,rows,...extra},through,new Set());
const p2={commercialOnly:true};
const party={role:"Operator",name:"Example",organization:true,start:"2024-01-01",end:null,evidence:"Registry"};
const r={...row,public:true,id:"X",date:"2025-01-31",imo:"1234567",registry:"Test",flag:"XX",capacity:100,
  capacityBasis:"Disclosed",parties:[party],cargoClass:"Bulk",low:20,high:50,cargoUnit:"tonnes",cargoMethod:"Range",notice:null};
const calc=v=>batch("Commercial fleet","tonnes",[{...r,...v}],undefined,p2).rows;
for(const role of ["Operator","Manager","Registered owner","Disclosed beneficial owner","Charterer","Cargo party"])
  assert.equal(calc({parties:[{...party,role}]})[0][4],role);
assert.throws(()=>calc({imo:"1234568"}),/checksum/);
assert.throws(()=>calc({high:15}),/bounds/);
assert.throws(()=>calc({parties:[{...party,organization:false}]}),/organization/);
assert.throws(()=>calc({parties:[{...party,end:"2024-12-31"}]}),/organization/);
const notice={imo:r.imo,authority:"Example",reference:"Test",date:r.date,listVersion:"Example",status:"Published"};
assert.match(calc({notice})[0].at(-1),/Published/);
assert.throws(()=>calc({notice:{...notice,imo:"1234568"}}),/exact IMO/);
console.log("Commercial IMO, public role dates, cargo bounds and exact notice identity passed.");
