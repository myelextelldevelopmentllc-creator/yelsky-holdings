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

const entry=vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";riskEntryCSV");
const values=Array.from({length:31},(_,i)=>
  ["2026-01-"+String(i+1).padStart(2,"0"),[100,160,124][i]??124,[0,50,-20][i]??0,
   [100,105,100][i]??100].join("\t")).join("\r\n");
const convert=(v,mode="values",through="2026-01-31")=>analyse(entry(v,mode),through);
const adjusted=convert(values);
assert.equal(adjusted.data.length,30);
close(adjusted.data[0].r,.1);
close(adjusted.data[1].r,-.1);
close(adjusted.data[1].b,100/105-1);
close(adjusted.compound,-.01);
close(adjusted.worst,-.1);
const noBenchmark=values.split("\r\n").map(line=>line.split("\t").slice(0,3).join(",")).join("\n");
assert.equal(convert(noBenchmark).benchmark,undefined);
close(convert(noBenchmark).compound,-.01);
const pasted=sample.split("\n").slice(1).join("\n");
assert.equal(JSON.stringify(convert(pasted.replaceAll(",","\t"),"returns")),JSON.stringify(result));
assert.equal(convert(pasted.split("\n").map(line=>line.split(",").slice(0,2).join(",")).join("\n"),"returns").benchmark,undefined);
assert.throws(()=>convert(values,"values","2026-01-30"));
assert.throws(()=>entry(values,"ambiguous"));
assert.throws(()=>entry("1".repeat(1000001),"returns"));
assert.throws(()=>convert(pasted.replace("-10","=1+1"),"returns"));
for(const bad of [values.replace("01-01","02-31"),values.replace("01-01","01-02"),
  values.replace("100\t0","100\t10"),values.replace("100\t0","0\t0"),
  values.replace("160\t50","160\t160"),values.replace("105","0"),
  values.replace("105",""),values.replace("105","NaN"),values.replace("105","1e9"),
  values.replace("-20","−20"),values.slice(values.indexOf("\n")+1),values+"\t"])
  assert.throws(()=>convert(bad));
console.log("Private entry, end-of-session flows, benchmark levels, validation and cutoffs passed.");

const currency=vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";riskCurrencyHistory");
// Independent H.10 price-ratio checkpoints, USD per EUR against USD per GBP.
// Eligible reports must have been published before the supplied cutoff.
for(const bad of [undefined,null,"","2025-02-29","2025-2-20","9999-99-99"]) {
  assert.throws(()=>analyse(sample,bad));
  assert.throws(()=>currency(bad));
}
assert.throws(()=>currency("2025-02-18"));
const first=currency("2025-02-19");
assert.equal(first.rows.at(-1)[0],"2025-02-14");
assert.equal(analyse(first.csv,"2025-02-19",0,first.opening).data.length,30);
assert.equal(currency("2025-03-03").rows.at(-1)[0],"2025-02-21");
const fx=currency("2025-03-04");
assert.equal(fx.rows.length,43);
assert.equal(fx.rows.filter(row=>row[1]===null&&row[2]===null).length,3);
assert.equal(fx.opening,"2025-01-02");
const r=analyse(fx.csv,"2025-03-04",0,fx.opening);
assert.equal(r.data.length,39);
assert.equal(r.cadence.unobserved,2);
assert.equal(r.cadence.longest,4);
assert.equal(r.cadence.sparse,false);
close(r.compound,1.0402/1.0261-1);
close(r.benchmarkReturn,1.2591/1.2376-1);
close(r.worst,-.0226343319);
assert.equal(r.episode.peak,"2025-01-24");
assert.equal(r.episode.trough,"2025-02-03");
assert.equal(r.episode.recovered,null);
close(r.vol,.0869198987);
close(r.sharpe,1.0570296151);
close(r.sortino,1.7094176565);
close(r.benchmark.beta,.9344132537);
close(r.benchmark.correlation,.8770910860);
close(r.benchmark.tracking,.0420912484);
close(r.tails[0].value,.0095111280);
close(r.tails[1].value,.0118269231);
close(r.tails[0].es,.0106987152);
close(r.tails[1].es,.0118269231);
// For 100 losses, ascending rank 95 is sixth from the top. ES takes the worst five.
const ranked=analyse(input(Array.from({length:100},(_,i)=>-(i+1)/10)),"2026-05-01");
close(ranked.tails[0].value,.095);
close(ranked.tails[0].es,.098);
close(ranked.tails[1].value,.099);
close(ranked.tails[1].es,.1);
assert.equal(result.episode.peak,null);
assert.equal(result.episode.trough,"2026-01-02");
assert.equal(result.episode.recovered,"2026-01-03");
assert.equal(flat.episode,null);
const sparse=analyse(sample,"2026-02-01",0,"2025-11-01");
assert.equal(sparse.cadence.sparse,true);
assert.equal(sparse.sharpe,null);
assert.equal(sparse.sortino,null);
assert.equal(sparse.vol,null);
assert.equal(sparse.benchmark,undefined);
assert.equal(sparse.tails.length,0);
close(sparse.compound,result.compound);
close(sparse.worst,result.worst);
close(sparse.benchmarkReturn,result.benchmarkReturn);
const dateGaps=sample.split("\n").map((line,i)=>i?new Date(Date.UTC(2025,0,i*3)).toISOString().slice(0,10)+line.slice(10):line);
assert.equal(analyse(dateGaps.join("\n"),"2026-02-01").cadence.sparse,true);
assert.throws(()=>analyse(sample,"2026-02-01",0,"2026-01-01"));
console.log("H.10 matched observations, risk checkpoints, disclosure cutoffs, gap suppression and drawdown dates passed.");

// Independent checkpoints use direct H.10 endpoint price changes.
const horizonLoss=vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";historicalLoss");
for(const [h,n,v95,e95,worst] of [
  [5,35,.018082139078580473,.019459090050070703,.02049180327868838],
  [10,30,.01715592832634394,.017511319903360557,.01768901569186887],
  [21,19,.0016167379933428316,.0016167379933428316,.0016167379933428316]
]) {
  const a=horizonLoss(r.data,h);
  assert.equal(a.n,n);
  close(a.tails[0].mass,n*.05);
  close(a.tails[1].mass,n*.01);
  close(a.tails[0].value,v95);
  close(a.tails[0].es,e95);
  close(a.tails[1].value,worst);
  close(a.tails[1].es,worst);
}
for(const invalid of [0,2,4,5.5,22,"5",null]) assert.throws(()=>horizonLoss(result.data,invalid));
for(const value of [NaN,Infinity,-1,-1.1,"1"]) assert.throws(()=>horizonLoss([{r:value}],1));
assert.throws(()=>horizonLoss(result.data.slice(0,4),5));
const rising=horizonLoss(Array.from({length:30},()=>({r:.02})),5);
close(rising.tails[0].value,1-1.02**5);
close(rising.tails[1].es,1-1.02**5);
console.log("Compound historical losses, tail weights and direct H.10 endpoint comparisons passed");
