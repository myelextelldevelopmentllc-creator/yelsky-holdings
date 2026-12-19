const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/graphite_plots.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function intradaySample("))+";"+ "intradaySample");
const t="2026-01-02T10:00:00Z",u="2026-01-02T10:01:00Z",end="2026-01-02T10:03:00Z",at="2026-01-02T11:00:00Z";
const q={id:"a",instrument:"A",venue:"V",type:"quote",time:t,known:t,version:1,cancelled:false,
  bid:99,ask:101,bidShares:3000,askShares:2000,sequence:1};
const a={...q,id:"b",type:"trade",price:100,shares:10,eligible:true};
const b={...a,id:"c",time:u,known:u,price:110,shares:30};
const p={instrument:"A",venue:"V",currency:"USD",unit:"shares",start:t,end,source:"Synthetic",session:"Custom",eligibility:"Regular"};
const rows=[q,a,b,{...b,id:"x",eligible:false},{...b,known:at,version:2,price:120}];
const r=run({...p,rows},end,1);
assert.equal(r.volume,40);
assert.equal(r.meanBps,200);
assert.equal(r.observed,1);
assert.equal(r.traded,2);
assert.equal(r.bins[1].last,undefined);
assert.equal(r.bins[2].vwap,null);
assert.equal(r.excluded,1);
assert.equal(r.vwap,107.5);
assert.equal(run({...p,rows},at,5).vwap,115);
assert.equal(run({...p,rows:[q]},at,1).vwap,null);
assert.equal(run({...p,rows:[q,{...q,id:"d",sequence:2,bid:101}]},at,1).meanBps,0);
assert.equal(run({...p,rows:[a,{...a,version:2,cancelled:true}]},at,1).volume,0);
for(const bad of [{...q,bid:102},{...a,venue:"X"},{...a,shares:0},{...a,version:2},{...a,time:end,known:end}])
  assert.throws(()=>run({...p,rows:[bad]},at,1));
assert.throws(()=>run({...p,rows},u,1));
console.log("Quote depth, VWAP, coverage, intervals, corrections, exclusions and cancellations passed.");
