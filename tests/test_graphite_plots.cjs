const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const p = vm.runInNewContext(fs.readFileSync("research/graphite_plots.js","utf8")+";GraphitePlots");
const bars = "date,open,high,low,close,volume\n2026-12-14,10,13,8,11,2\n2026-12-11,8,11,7,10,3\n2026-12-15,11,12,9,12,4";
const input = p.parse(bars,false,"2026-12-15");
assert.equal(input[0].date,"2026-12-11");
const week = p.resample(input,"week");
assert.equal(week.length,2);
assert.deepEqual({...week[1]}, {date:"2026-12-15",open:10,high:13,low:8,close:12,volume:6});
assert.equal(p.resample(input,"month")[0].volume,9);
for(const bad of ["10,9,8,11,2","10,13,11,11,2","10,13,8,11,-1","10,13,8,11,"]) {
  assert.throws(()=>p.parse(bars.replace("10,13,8,11,2",bad),false,"2026-12-15"));
}
assert.throws(()=>p.parse(bars,false,"2026-12-14"));
assert.throws(()=>p.parse(bars.replace("2026-12-14","2026-12-11"),false,"2026-12-15"));
const relative = p.relative(input,[input[0],{...input[2],close:11}]);
assert.equal(relative.length,2);
assert.ok(Math.abs(relative[1].value-10)<1e-8);
const curve = "date,months,yield_pct\n2026-12-14,120,3.25\n2026-12-14,3,-0.5";
assert.equal(p.parse(curve,true,"2026-12-15")[0].yield_pct,-0.5);
assert.throws(()=>p.parse(curve.replace("2026-12-14","2026-12-11"),true,"2026-12-15"));
console.log("Graphite OHLCV, aggregation, matched performance and yield curve checks passed.");
