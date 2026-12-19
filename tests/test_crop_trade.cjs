const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const run=vm.runInNewContext(["economic_accounts","release_analysis"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+";releaseAnalysis");
const common={area:"Example",commodity:"Corn",unit:"kt",definition:"Test",adjustment:"NSA"};
const p={...common,analysis:"Crop balance",useBasis:"Domestic plus exports"};
const a={seasonStart:"2025-09-01",seasonEnd:"2026-08-31",vintage:"A",issued:"2025-08-02",known:"2025-08-03",
  source:"Example",status:"Forecast",opening:10,production:100,imports:10,domestic:80,exports:20,ending:20};
const b={...a,vintage:"B",issued:"2025-10-01",known:"2025-10-05",production:110,ending:30};
const calc=(rows,packet=p,cut=b.known)=>run({...packet,rows},cut).rows;
assert.equal(calc([b,a])[0][11],30);
assert.equal(calc([b,a])[0][12],10);
assert.equal(calc([b,a],p,b.issued)[0][11],20);
assert.equal(calc([a],{...p,useBasis:"Domestic"})[0][11],25);
assert.equal(calc([{...a,imports:null}])[0][11],null);
assert.equal(calc([{...a,ending:19}])[0][11],null);
assert.equal(calc([{...a,domestic:0,exports:0,ending:120}])[0][11],null);
assert.equal(calc([{...a,opening:.1,production:.2,imports:0,domestic:.2,exports:0,ending:.1}])[0][11],50);
assert.throws(()=>calc([a,a]));
assert.throws(()=>calc([{...a,unit:"lb"}]));
const sale={...common,analysis:"Export sales",destination:"Example B"};
const w={...a,issued:"2025-10-01",known:"2025-10-02",period:"2025-09-11",netSales:10,shipped:8,outstanding:51};
const x={...w,period:"2025-09-18",netSales:-2,shipped:12,outstanding:37};
const next=calc([x,w],sale)[1];
assert.equal(next[6],-14);
assert.equal(next[7],-14);
assert.equal(next[8],0);
assert.equal(calc([w,{...x,period:"2025-09-25"}],sale)[1][8],null);
assert.equal(calc([w,{...x,outstanding:null}],sale)[1][7],null);
const before={...w,seasonStart:"2024-09-01",seasonEnd:"2025-08-31",period:"2025-08-28"};
assert.equal(calc([before,{...w,period:"2025-09-04"}],sale)[1][7],null);
for(const bad of [{period:"2025-10-03"},{shipped:-1},{destination:"Other"},{seasonEnd:"2026-11-01"}])
  assert.throws(()=>calc([{...w,...bad}],sale));
console.log("Crop balances, forecast revisions, sales cancellations, missing weeks and season isolation passed.");
// USDA WASDE 677 p.11, November column only. Prior seasons use the same
// publication vintage and must not leak into the November 9 snapshot.
const wheat={...p,area:"US",commodity:"Wheat",unit:"million bushels",definition:"WASDE 677"};
const releases=[
  [2024,"Reported",696,1979,150,1141,829,855],
  [2025,"Estimate",855,1989,125,1141,908,920],
  [2026,"Forecast",920,1534,145,1106,750,743]
].map(([year,status,opening,production,imports,domestic,exports,ending])=>({
  seasonStart:year+"-06-01",seasonEnd:(year+1)+"-05-31",vintage:"677",issued:"2026-11-10",
  known:"2026-11-10",source:"USDA WASDE 677 p.11",status,opening,production,imports,domestic,exports,ending
}));
assert.equal(calc(releases,wheat,"2026-11-09").length,0);
const observed=calc(releases,wheat,"2026-11-10");
assert.equal(observed.length,3);
for(const [i,total] of [1970,2049,1856].entries()) {
  assert.equal(observed[i][9],0);
  assert.equal(observed[i][10],total);
  assert.equal(observed[i][11],100*releases[i].ending/total);
}
console.log("USDA WASDE 677 wheat balances and publication cutoff passed for three marketing years.");
