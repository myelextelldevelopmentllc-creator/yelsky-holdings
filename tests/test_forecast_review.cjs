const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const run=vm.runInNewContext(fs.readFileSync("research/indicators.js","utf8")+"\nforecastReview");
const f={edition:"Jan",source:"Synthetic",issued:"2025-01-10",target:"2025-02",value:100};
const a={issued:"2025-03-02",target:f.target,value:90,source:"Synthetic"};
const packet={series:"WTI",region:"US",origin:"Synthetic",unit:"USD/bbl",scenario:"Base",
  forecasts:[{...f,issued:"2025-01-20",value:94},f,{...f,issued:"2025-02-01",target:"2025-03",value:87},
    {...f,issued:"2025-03-01",target:"2025-04",value:75},{...f,issued:"2024-12-11",edition:"Dec",value:80}],
  actuals:[a,{...a,issued:"2025-03-10",value:89},{...a,issued:"2025-04-20",target:"2025-03"}]};
const calc=(p=packet,day="2025-05-01",policy="First release")=>run(p,day,policy);
const [one,two]=calc().metrics;
assert.equal(one.n,2);assert.equal(one.total,3);assert.equal(one.mae,3.5);assert.equal(one.bias,.5);
assert.equal(one.rmse,Math.sqrt(12.5));assert.equal(two.bias,-10);
assert.equal(calc().rows[2].revision,-6);
assert.equal(calc(packet,"2025-03-01").metrics[0].mae,null);
assert.equal(calc(packet,"2025-03-09","Latest known").metrics[0].bias,4);
assert.equal(calc(packet,"2025-03-10","Latest known").metrics[0].bias,5);
for (const patch of [{target:"2025-01"},{value:null},{unit:"EUR"},{scenario:"Low"},{issued:"2024-02-30"}])
  assert.throws(()=>calc({...packet,forecasts:[{...f,...patch}]}));
assert.throws(()=>calc({...packet,actuals:[a,a]}));
assert.throws(()=>calc({...packet,actuals:[{...a,issued:"2025-02-25"}]}));
console.log("Forecast revisions, monthly cohorts, release lag, missing coverage, MAE, RMSE, bias and vintage checks passed.");
