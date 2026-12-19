const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const run=vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+"\nhedgeCandidates");
const data=Array.from({length:30},(_,i)=>({day:String(i),r:i%2?.02:-.02}));
const csv=(flip=false)=>"date,AAA,BBB,CCC,DDD,EEE\n"+data.map(({day,r},i)=>
  [day,r*(i>=20&&flip?-200:200),-r*50,1,i===0?"":1,i===29?"":r*100].join(",")).join("\n");
const a=run(data,csv(),20), b=run(data,csv(true),20);
assert.equal(a.ranked[0].weight,-.5);
assert.equal(a.ranked[0].after,1);
assert.equal(b.ranked[0].after,-3);
assert.equal(b.ranked[0].before,1);
assert.equal(b.ranked[1].after,null);
assert.equal(b.ranked[2].capped,true);
assert.equal(b.ranked[2].weight,1);
assert.equal(b.excluded.length,2);
assert.throws(()=>run(data,csv(),21));
for(const pair of [["AAA","BBB"],["\n1,","\n0,"],["AAA","A B"],["-4,","-100,"]])
  assert.throws(()=>run(data,csv().replace(...pair),20));
assert.throws(()=>run(data.map(d=>({...d,r:0})),csv(),20));
console.log("Hedge ordering, holdout reversal, caps, gaps, duplicates and invalid dates passed.");
