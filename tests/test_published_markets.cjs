const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/desk.js","utf8");
const read=vm.runInNewContext(src.slice(src.indexOf("function activityRows("))+";activityRows");
const row={start:"2024-11-01",end:"2024-11-30",known:"2024-12-04",published:"2024-12-03",
  definition:"Synthetic threshold",source:"Fixture",id:"A",universe:"Test",version:"a",citation:"Table 1"};
const block={...row,kind:"block",atsTrades:1,otherTrades:3,atsShares:0,otherShares:8};
const revised={...block,version:"b",known:"2024-12-10",published:"2024-12-09",atsTrades:3};
const cells=read([revised,block],"2024-12-10").block;
assert.equal(cells[0][8],"Earlier");
assert.equal(cells[1][8],"Latest");
assert.equal(cells[1][13],"50");
assert.equal(cells[0][16],"0");
assert.equal(read([revised,block],"2024-12-09").block.length,1);
assert.equal(read([revised,block],"2024-12-09").block[0][13],"25");
const run=r=>read([r],"2024-12-31")[r.kind][0];
assert.equal(run({...block,atsShares:null})[16],"—");
assert.equal(run({...block,otherShares:0})[16],"—");
const reg={...row,kind:"registrations",firms:null,coverage:"Unknown",registration:"Test"};
assert.equal(run(reg)[11],"—");
assert.equal(run({...reg,firms:0})[11],"0");
const debt={...row,kind:"structured",product:"CMBS",issuerClass:"Non-agency",vintage:"2020",rating:null,term:"15Y",
  couponPct:4,price:98.25,priceBasis:"% par",volume:80,volumeUnit:"USD m",volumeStatus:"Capped",frequency:"Monthly"};
for(const product of ["TBA","Specified pool","ARM","Hybrid ARM","CMO","CMBS","ABS","CBO","CDO","CLO"])
  assert.equal(run({...debt,product})[20],"Capped");
assert.equal(run({...debt,volume:null,volumeStatus:"Suppressed"})[18],"—");
assert.throws(()=>read([block,{...revised,version:"a"}],"2024-12-20"));
for(const r of [{...debt,volume:null},{...debt,volumeStatus:"Suppressed"},{...debt,rating:34},
  {...block,atsTrades:1.2},{...reg,firms:-1},{...block,definition:null},{...block,start:"2024-12-01"}])
  assert.throws(()=>run(r));
console.log("ATS and non-ATS denominators, source revisions, registration counts, ten structured products and volume caps passed");
