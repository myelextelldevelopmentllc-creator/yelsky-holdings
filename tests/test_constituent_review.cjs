const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const run=vm.runInNewContext(fs.readFileSync("research/graphite_plots.js","utf8")+";constituentReview");
const asOf="2025-05-02",previous="2025-05-01",formation="2024-05-02",skip="2025-04-02";
const p=(value,date=asOf)=>({date,known:date,value});
const a={id:"A",source:"Synthetic",sector:"Industry",start:"2020-01-01",end:null,priorIndex:p(100,previous),
  endIndex:p(110),formationIndex:p(80,formation),skipIndex:p(100,skip),trailingCash:p(2),close:p(50),marketCap:p(100)};
const rows=[a,{...a,id:"B",marketCap:p(50),endIndex:p(90),trailingCash:p(0)},
  {...a,id:"C",endIndex:p(90,previous),marketCap:{...p(10),known:"2025-05-03"}},
  {...a,id:"D",start:asOf}];
const packet={universe:"Synthetic",unit:"USD",basis:"total return",membershipKnown:previous,formation,skip,previous,asOf,rows};
const study=run(packet,asOf);
assert.equal(study.outside,1);
assert.equal(study.breadth[0][7],50);
assert.equal(study.breadth[0][3],1);
assert.ok(Math.abs(study.breadth[0][8])<1e-9);
assert.equal(study.tables.cap[0][1],"B");
assert.equal(study.tables.cap.length,2);
assert.equal(study.tables.yieldRate[0][3],4);
assert.equal(study.tables.yieldRate[2][3],0);
assert.equal(study.tables.momentum[2][0],1);
assert.equal(study.tables.momentum[2][3],25);
assert.equal(run({...packet,rows:[{...a,endIndex:null}]},asOf).breadth[0][8],null);
for(const patch of [{basis:"raw"},{membershipKnown:asOf},{rows:[a,a]},{rows:[{...a,marketCap:p(-2)}]}])
  assert.throws(()=>run({...packet,...patch},asOf));
assert.throws(()=>run(packet,previous));
console.log("Matched sessions, breadth, return basis, membership dates, dividend zeroes, momentum ties and cap revisions passed.");
