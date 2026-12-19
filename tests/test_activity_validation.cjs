const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/connected.js","utf8");
const run=vm.runInNewContext(src+";"+ "macroEvidence");
const p={permitted:true,product:"Fixture",edition:"v1",method:"Test",unit:"index"};
const a={id:"A",region:"R",release:"2025-02-02",vintage:"2025-02-03",citation:"Fixture"};
const batch=(source,rows,props={},day="2025-05-01")=>run({...p,source,rows,...props},day);
const props={driver:"Weather",region:"R",outputUnit:"points",baseline:"Seasonal",trainThrough:"2025-01-31",minimumCoverage:80};
const rows=["2024-01","2024-02","2024-03","2025-02"].map((month,i)=>({...a,id:month,month,
  inputKnown:i===3?"2025-03-01":"2024-09-01",release:i===3?"2025-03-02":"2024-10-01",vintage:i===3?"2025-03-03":"2024-10-02",
  normalKnown:"2023-12-31",coveragePct:90,normal:10,value:10+i,output:i===3?108:100+i*2,masked:true}));
const calc=(rows,extra={})=>batch("Activity validation",rows,{...props,...extra});
assert.equal(calc(rows).rows[0].slice(6,10).join("/"),"108/106/-2/102");
assert.match(calc(rows).note,/MAE 2/);
assert.equal(calc(rows,{driver:"Night lights"}).rows[0][3],"30");
for(const change of [{inputKnown:"2025-03-02"},{coveragePct:70}])
  assert.throws(()=>calc([...rows.slice(0,3),{...rows[3],...change}]),/held-out/);
assert.throws(()=>calc(rows.map(x=>({...x,masked:false})),{driver:"Night lights"}),/mask/i);
assert.throws(()=>calc(rows.map(x=>({...x,normalKnown:"2025-02-01"}))),/normal/);
assert.throws(()=>calc(rows.map(x=>({...x,value:1}))),/variation/);
console.log("Holdout separation, training-only slope, coverage, baseline timing, radiance and weather controls passed.");
