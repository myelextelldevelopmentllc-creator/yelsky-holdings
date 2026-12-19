const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const src=fs.readFileSync("research/global_economy.js","utf8");
const calc=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";countryEdges");
const ids=new Set(["USA","CAN","MEX"]);
const r={partner:"CAN",value:30,known:"2026-01-01",evidence:"Fixture",confidence:"reviewed",basis:"CIF",
  mirror:{value:28,known:"2026-01-03",basis:"FOB",evidence:"Other"}};
const batch={reporter:"USA",product:"Fixture",edition:"Test",unit:"USD",flow:"import",start:"2025-01-01",end:"2025-12-31",
  total:{value:100,known:"2026-01-02",evidence:"Total"},edges:[r,{...r,partner:"MEX",value:70,known:"2026-01-03",mirror:null}]};
const run=d=>calc(batch,"2026-01-0"+d,ids);
assert.equal(run(1).total,null);
assert.equal(run(2).hhi,null);
assert.equal(run(2).edges[0].difference,null);
assert.equal(run(3).hhi,5800);
assert.equal(run(3).edges[1].difference,-2);
assert.equal(run(3).edges[1].from,"CAN");
batch.flow="export";
assert.equal(run(3).edges[1].difference,2);
assert.equal(run(3).edges[1].to,"CAN");
batch.total.value=99;
assert.throws(()=>run(3));
batch.total=null;
batch.edges.push(r);
assert.throws(()=>run(3));
batch.edges=[{...r,partner:"WLD"}];
assert.throws(()=>run(3));
console.log("Edge direction, mirror sign, vintages, HHI coverage and partner integrity passed");
