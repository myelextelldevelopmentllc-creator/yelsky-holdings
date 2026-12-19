const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const analyse=vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";portfolioHistory");
const close=(observed,target)=>assert.ok(Math.abs(observed-target)<1e-10,observed+" vs "+target);
function input(series,bench) {
  const header="date,return_pct"+(bench?",benchmark_pct":"");
  return [header,...series.map((r,i)=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10)+","+r+(bench?","+bench[i]:""))].join("\n");
}
const series=Array(30).fill(0);
series[0]=-10;series[1]=-5;series[2]=20;
const sample=input(series,series.map(n=>n/2));
const result=analyse(sample,"2026-02-01");
close(result.worst,-.145);
close(result.compound,.026);
close(result.tails[0].value,.05);
close(result.tails[0].es,(.1+.025)/1.5);
close(result.tails[1].value,.1);
close(result.tails[1].es,.1);
close(result.benchmark.beta,2);
close(result.benchmark.correlation,1);
const daily=Math.sqrt((.0525-.05**2/30)/29);
close(result.vol,daily*Math.sqrt(252));
close(result.sharpe,.05/30*Math.sqrt(252)/daily);
close(result.sortino,.05/30*Math.sqrt(252)/Math.sqrt(.0125/30));
close(result.benchmark.tracking,result.vol/2);
const flat=analyse(input(Array(30).fill(0),series),"2026-02-01");
assert.equal(flat.benchmark.correlation,null);
assert.equal(flat.sharpe,null);
assert.equal(flat.sortino,null);
assert.equal(flat.worst,0);
const positive=analyse(input(Array(100).fill(1)),"2026-12-31");
close(positive.tails[0].value,-.01);
close(positive.tails[1].es,-.01);
assert.equal(positive.sortino,null);
assert.equal(positive.benchmark,undefined);
assert.ok(analyse(sample,"2026-02-01",10).sharpe<result.sharpe);
assert.throws(()=>analyse(sample,"2026-01-29"));
assert.throws(()=>analyse(sample,"2026-02-01",NaN));
assert.throws(()=>analyse(sample,"2026-02-01",-100));
for(const bad of [sample.replace("01-02","01-01"),sample.replace("01-02","02-31"),
  sample.replace("-10,","-100,"),sample.replace("-10,",","),sample.replace("-10,","Infinity,"),
  sample.replace(",20,",",20,1,"),input(series.slice(1)),sample.replace("return_pct","value")])
  assert.throws(()=>analyse(bad,"2026-02-01"));
console.log("Daily returns, drawdown, paired risk, volatility, Sharpe, Sortino, VaR, fractional expected shortfall, zero variance and validation passed.");
