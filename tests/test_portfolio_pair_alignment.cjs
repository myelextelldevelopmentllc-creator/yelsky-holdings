"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=file=>fs.readFileSync("research/"+file+".js","utf8");
const {portfolioPair:pair,portfolioReturnHistory:history,matchedEndCorrelation:aligned}=vm.runInNewContext(
  src("terminal_math")+"\n"+src("terminal")+";({portfolioPair,portfolioReturnHistory,matchedEndCorrelation})");
const points=Array.from({length:400},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),value:99+i%4}));
const record={adjustment:"split",points,source:"  Local prices  "},cutoff="2026-02-05";
const a=history(record,cutoff),stale=history({...record,points:points.slice(0,40)},cutoff);
assert.equal(a.source,"Local prices");
assert.equal(pair(a,a).value,1);
assert.equal(pair(a,a).end,"2026-02-04");
assert.equal(pair(a,a).observations,399);
assert.equal(pair(a,stale),null);
assert.equal(pair(stale,a),null);
assert.equal(pair(a,{...a,adjustment:"total_return"}),null);
assert.equal(aligned(points,points.filter((_,i)=>i!==398)),null);
assert.equal(aligned(points.slice(0,30),points.slice(0,30)),null);
assert.equal(pair(a,null),null);
assert.equal(history(record,"2026-02-04").points.at(-1).date,"2026-02-03");
assert.equal(history(record,"2025-01-31"),null);
assert.equal(history(record,"2025-02-01").points.length,31);
assert.equal(history(record,"2025-02-29"),null);
assert.equal(history({...record,points:points.slice().reverse()},cutoff).points[0].date,"2025-01-01");
assert.equal(pair(a,history({...record,points:points.filter((_,i)=>i!==5)},cutoff)).observations,397);
for(const patch of [{source:""},{source:null},{adjustment:"unknown"},{points:null},{points:points.concat(points[0])},
  {points:Array(10001).fill(points[0])}]){
  assert.equal(history({...record,...patch},cutoff),null);
}
for(const bad of [null,{}, {date:"2026-02-29",value:10},...["9",0,Infinity,-2,NaN].map(value=>({date:"2024-07-01",value}))]){
  assert.equal(history({...record,points:points.concat(bad)},cutoff),null);
}
