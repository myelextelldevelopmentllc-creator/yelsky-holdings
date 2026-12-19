const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/connected.js","utf8");
const run=vm.runInNewContext(src+";"+ "macroEvidence");
const p={permitted:true,product:"Fixture",edition:"v1",method:"Test",unit:"index"};
const a={id:"A",region:"R",release:"2025-02-02",vintage:"2025-02-03",citation:"Fixture"};
const batch=(source,rows,props={},day="2025-05-01")=>run({...p,source,rows,...props},day);
const r={...a,platform:"Sentinel-2",collection:"Test",variable:"Optical",acquired:"2025-01-01",resolutionM:10,
  access:"Restricted",doi:null,cloudPct:50};
const calc=(...rows)=>batch("Image catalog",rows).rows;
assert.equal(calc(r)[0][7],"Restricted");
assert.equal(calc({...r,platform:"Sentinel-1",cloudPct:null})[0][9],"—");
assert.equal(calc({...r,platform:"Aerial",acquired:"1960-01-01"})[0][0],"1960-01-01");
assert.throws(()=>calc({...r,acquired:"2025-03-01"}),/acquisition/);
assert.throws(()=>calc({...r,platform:"Sentinel-1"}),/platform/);
assert.throws(()=>calc({...r,access:""}),/constraints/);
assert.throws(()=>batch("Image catalog",[r],{permitted:false}),/permitted/);
assert.throws(()=>calc(r,r),/Duplicate/);
assert.equal(batch("Image catalog",[r],{},"2025-02-02").rows.length,0);
console.log("Image metadata, radar cloud exclusion, aerial dates, rights and revision boundary passed.");
