const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/interface.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function fundDisclosures("))+";fundDisclosures");
const pos={public:true,id:"A",instrument:"Test",type:"Swap",marketValue:-35,notional:250,exposure:null,source:"Fixture"};
const base={public:true,fund:"F1",series:"Sample",name:"Synthetic",shareClass:"A",currency:"USD",
  authority:"SEC N-PORT",accession:"1",period:"2025-01-31",filed:"2025-02-25",released:"2025-03-31",known:"2025-04-02",
  source:"Fixture",strategy:null,fees:null,liquidity:null,risks:null,leverage:null,holdings:[pos]};
const amend={...base,accession:"2",filed:"2025-03-01",released:"2025-04-03",known:"2025-04-04",holdings:null};
const rows=[base,amend,{...base,shareClass:"B"},{...base,authority:"EDINET"},{...base,authority:"Open DART"}];
assert.equal(run(rows,base.filed).length,0);
assert.equal(run(rows,base.released).length,0);
assert.equal(run(rows,base.known,"f1").length,4);
assert.equal(run(rows,amend.known,"sample").length,4);
assert.equal(run(rows,amend.known,"",true).length,5);
assert.equal(run(rows,amend.known)[0].r.holdings,null);
assert.equal(run([base],base.known)[0].lag,59);
assert.equal(run([base],base.known)[0].r.holdings[0].exposure,null);
assert.equal(run([base],base.known,"unrelated").length,0);
for(const invalid of [{public:false},{known:"2025-03-30"},{filed:"2025-01-18"},{holdings:[pos,pos]},
  {holdings:[{...pos,public:false}]},{holdings:[{...pos,notional:"250"}]},{authority:"Other"}])
  assert.throws(()=>run([{...base,...invalid}],amend.known));
assert.throws(()=>run([base,{...amend,filed:base.filed}],amend.known));
assert.throws(()=>run([base,{...amend,accession:base.accession}],amend.known));
console.log("Release lag, public flag, correction history, share classes, missing exposures and duplicate rejection passed");
