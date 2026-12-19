const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const code = ["connected","release_analysis"].map(name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n");
const {growthHistory,growthScore} = vm.runInNewContext(code+";({growthHistory,growthScore})");
const id = "NY.GDP.MKTP.KD.ZG", date = "2026-12-19";
function batch(values) {
  const rows = values.map((value,i)=>({
    date:String(2016+i),indicator:{id},countryiso3code:"USA",value
  })).reverse();
  return [[{sourceid:"2",page:1,pages:1,total:rows.length,lastupdated:date},rows]];
}
const values = [1,2,3,-1,0,1,2,3,4,5];
const run = (pages,window=3,code="USA")=>growthScore(growthHistory(pages,date),code,window);
const review = run(batch(values));
assert.equal(review.rows.length,11);
assert.equal(review.rows[3].mean,2);
assert.equal(review.rows[3].meanError,-3);
assert.equal(review.rows[3].priorError,-4);
assert.equal(review.rows[3].state,"Contraction");
assert.equal(review.rows[4].state,"Flat");
assert.equal(review.rows[4].priorError,1);
assert.equal(review.pairedYears,7);
assert.equal(review.contractions,1);
assert.equal(review.mean.missedContractions,1);
assert.equal(review.prior.falseContractions,1);
assert.equal(review.rows.at(-1).year,2026);
assert.equal(review.rows.at(-1).actual,null);
assert.equal(review.rows.at(-1).mean,4);
assert.equal(review.rows.at(-1).meanError,null);
assert.equal(run(batch(values),5).rows.at(-1).mean,3);
const subset = run(batch([1,2,3,4,5]));
assert.equal(subset.pairedYears,2);
assert.equal(subset.mean.mae,2);
assert.equal(subset.mean.rmse,2);
assert.equal(subset.mean.bias,2);
assert.equal(subset.prior.mae,1);
assert.equal(subset.rows[5].state,"Absent");
assert.equal(subset.rows.at(-1).mean,null);
const flat = run(batch([-0.1,-0.2,0.3,0]));
assert.equal(flat.rows[3].mean,0);
assert.equal(flat.mean.falseContractions,0);
// Changing the target or any later observation must leave this estimate intact.
for (let i=3;i<10;i++) {
  const altered = values.map((n,k)=>k>=i?80:n);
  assert.equal(run(batch(altered)).rows[i].mean,review.rows[i].mean);
}
const gap = run(batch([0,0,0,null,4,5,6,7,8,9]));
assert.equal(gap.rows[3].state,"Unreported");
assert.equal(gap.rows[3].mean,0);
assert.equal(gap.rows[3].priorError,null);
for (let i=4;i<7;i++) assert.equal(gap.rows[i].mean,null);
assert.equal(gap.rows[7].mean,5);
assert.equal(gap.pairedYears,3);
assert.equal(run(batch(values),3,"CAN").mean,null);
assert.equal(run(batch(values),3,"CAN").rows.at(-1).mean,null);
assert.throws(()=>run(batch(values),3,"WLD"));
assert.throws(()=>run(batch(values),4));
assert.throws(()=>run([]));
assert.throws(()=>run(batch(values.concat(8))));
assert.throws(()=>run(batch([-101])));
assert.throws(()=>run(batch(["0"])));
for (const patch of [{sourceid:1},{pages:2},{total:4},{lastupdated:"2026-12-20"},{lastupdated:"2026-02-29"}]) {
  const pages=batch(values);
  Object.assign(pages[0][0],patch);
  assert.throws(()=>run(pages));
}
const dup = batch(values);
dup[0][1][0].date = "2024";
assert.throws(()=>run(dup));
assert.throws(()=>run([...batch(values),...batch(values)]));
const mixed = batch(values);
mixed[0][1][1].indicator.id="FP.CPI.TOTL.ZG";
assert.throws(()=>run(mixed));
console.log("Sequential GDP means, paired errors, contraction flags, gap handling, cutoff and source validation passed.");
