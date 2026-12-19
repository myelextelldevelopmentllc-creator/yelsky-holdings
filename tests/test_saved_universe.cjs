const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const compare=vm.runInNewContext(fs.readFileSync("research/scan.js","utf8")+";savedUniverse");
const score=(n,r)=>({score:n,rank:r,reason:"screened",run_id:"abc",peer_cohort:"sic_30"});
const first={ticker:"A",exchange:"X",cik:"1",screens:{a:score(100,1),b:score(10,9)}};
const second={...first,exchange:"Y",screens:{b:score(0,3)}};
const original=new Map([[first,{a:score(0,20),b:score(20,2)}]]);
const run=(rows)=>compare(rows,original,"a","b");
const r=run([first,second]);
assert.equal(r.data[0].a.score,0);
assert.equal(r.data[0].a.rank,20);
assert.equal(r.data[0].state,"Both");
assert.equal(r.data[1].state,"Right only");
assert.equal(r.data[1].cohort,"Unmatched cohort");
assert.equal(first.screens.a.score,100);
assert.throws(()=>run([first,first]),/Duplicate/);
assert.throws(()=>compare([],original,"b","b"),/different/);
second.screens.b.run_id="def";
assert.throws(()=>run([first,second]),/Mixed/);
for(const bad of [{rank:null},{score:null},{run_id:null},{score:Infinity},{reason:"not_screened"}]){
  second.screens.b={...score(4,2),...bad};
  assert.equal(run([second]).data[0].state,"Neither");
}
console.log("Original ranks, zero, incomplete coverage, identity keys and mixed runs passed");
