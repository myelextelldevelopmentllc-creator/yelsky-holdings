"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");
const calculate = vm.runInNewContext(fs.readFileSync("research/graphite_plots.js","utf8")+
  ";GraphitePlots.datedIndicators");
const day = i => new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10);
const bars = Array.from({length:120}, (_,i) => {
  const close = 110 + (i*7%17) + Math.floor(i/11) - (i*5%9);
  return {date:day(i),open:close,high:close+2+i%3,low:close-2-i%4,close,volume:10*(i%6+1)};
});
const series = calculate(bars,day(119));
const near = (v,t) => assert.ok(Number.isFinite(v) && Math.abs(v-t)<1e-10, v+" vs "+t);
// Independent decimal calculations using true range and the positive and
// negative directional indices, not the simplified common-divisor formula.
const keys = ["k","d","adx","obv","mfi","roc","conversion","base","spanA","spanB","lagClose"];
for(const [i,expected] of [
  [27,[45.45454545454545,46.96969696969697,3.9347050830500967,50,52.20813555248453,2.7027027027027026,116,114,null,null,114]],
  [51,[32,44.717948717948715,4.201180786609529,270,60.823135534518585,2.7777777777777777,117,116,114.5,null,111]],
  [77,[62.5,59.294871794871796,4.133752137558294,540,60.10794382728988,-3.937007874015748,119,119.5,116.5,116,122]],
  [119,[33.333333333333336,47.22222222222222,3.912210938302633,650,52.06113941639648,2.586206896551724,124,121.5,122.75,121,119]]
]) {
  const r=series[i];
  assert.equal(r.date,day(i));
  assert.equal(r.lagDate,day(i-26));
  keys.forEach((k,j)=>expected[j]===null ? assert.equal(r[k],null) : near(r[k],expected[j]));
}
for(const [key,first] of Object.entries({k:13,d:15,adx:27,obv:1,mfi:14,roc:12,conversion:8,
  base:25,spanA:51,spanB:77,lagClose:26})) {
  assert.ok(series.slice(0,first).every(r=>r[key]===null),key);
  assert.ok(Number.isFinite(series[first][key]),key);
}
for(const i of [0,13,14,15,25,26,27,50,51,76,77,79,119])
  assert.deepEqual(calculate(bars,day(i)),series.slice(0,i+1));
assert.equal(calculate(bars,day(-1)).length,0);
const altered=bars.map((p,i)=>i>77 ? {...p,high:1e6,close:1e6} : p);
assert.deepEqual(calculate(altered,day(119)).slice(0,78),series.slice(0,78));
const late=calculate(altered,day(103)).at(-1);
assert.equal(late.spanA,(series[77].conversion+series[77].base)/2);
assert.equal(late.spanB,(Math.max(...bars.slice(26,78).map(p=>p.high))+
  Math.min(...bars.slice(26,78).map(p=>p.low)))/2);
const trend=(v=1,volume=10)=>bars.map((p,i)=>{
  const close=200+i*v;
  return {date:p.date,open:close,close,high:close,low:close,volume};
});
for(const v of [1,-1]) {
  const r=calculate(trend(v),day(119)).at(-1);
  for(const key of ["k","d","mfi"]) near(r[key],v===1?100:0);
  near(r.adx,100);
  assert.equal(r.obv,1190*v);
}
const flat=calculate(trend(0),day(119)).at(-1);
for(const key of ["k","d","mfi","adx"]) assert.equal(flat[key],null);
assert.equal(flat.roc,0);
assert.equal(flat.obv,0);
assert.equal(flat.spanB,200);
const ties=calculate(bars.map((p,i)=>({...p,open:200,close:200,high:200+i,low:200-i})),day(119)).at(-1);
assert.equal(ties.adx,null);
assert.equal(ties.obv,0);
assert.equal(ties.mfi,null);
const noFlow=calculate(trend(1,0),day(119)).at(-1);
assert.equal(noFlow.mfi,null);
assert.equal(noFlow.obv,0);
const missing=calculate(bars.map((p,i)=>i===92?{...p,volume:null}:p),day(119));
assert.equal(missing[92].obv,null);
assert.equal(missing[119].obv,null);
assert.equal(missing[105].mfi,null);
assert.equal(missing[106].mfi,series[106].mfi);
assert.equal(missing[92].roc,series[92].roc);
const huge=calculate(trend(1,1e15),day(119));
assert.equal(huge[9].obv,9e15);
assert.equal(huge[10].obv,null);
const sparse=calculate(bars.map((p,i)=>({...p,date:day(i*7)})),day(900));
assert.ok(sparse.every(r=>keys.every(k=>r[k]===null)));
const gap=bars.map((p,i)=>({...p,date:day(i+(i>=40?9:0))}));
assert.deepEqual(calculate(gap,day(130)).slice(40),calculate(gap.slice(40),day(130)));
for(const edit of [{date:"2024-02-30"},{date:day(0)},{close:0},{low:200},{high:10},{volume:-1},
  {volume:0.5},{volume:"2"},{open:null},{high:NaN},{volume:Infinity}])
  assert.throws(()=>calculate([bars[0],{...bars[1],...edit}],day(119)));
assert.throws(()=>calculate([bars[1],bars[0]],day(119)));
assert.throws(()=>calculate([bars[0]],"2024-02-30"));
console.log("Dated stochastic, ADX, OBV, MFI, ROC and Ichimoku values, shifts, gaps and cutoffs passed");

// Identical H+L+C or H+L sums can differ after binary rounding. A false
// direction would create money flow or ADX even in a fully tied window.
function alternate(first,second) {
  const prices=bars.slice(0,32).map(({date},i)=>{
    const [high,low,close]=i%2?second:first;
    return {date,open:close,high,low,close,volume:100};
  });
  return calculate(prices,day(31));
}
for(const x of alternate([10.5,7,7.2],[10.5,7.1,7.1])) assert.equal(x.mfi,null);
for(const x of alternate([9.9,6.2,7],[10.1,6,7])) assert.equal(x.adx,null);
for(const scale of [1,1e5,1e-4]) {
  const a=[10,7,9].map(v=>v*scale);
  const b=[10.01,7,9].map(v=>v*scale);
  near(alternate(a,b).at(-1).adx,100);
  near(alternate(a,b).at(-1).mfi,100*26.01/52.01);
}
// A genuine single decimal step survives even when the floating-point sums coincide.
near(alternate([10,7,9],[10,7,9.000000000000002]).at(-1).mfi,50);
