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

// B5-012. Each pair is drawn from the same closed session and share basis.
const movers={session:"XNYS regular",basis:"split adjusted",observedAt:asOf+"T21:30:00Z"};
const print=(value,date=asOf)=>({date,value,knownAt:date+"T21:00:00Z"});
const moves={session:movers.session,basis:movers.basis,
  priorPrice:print(50,previous),price:print(55),priorShares:print(30,previous),shares:print(60)};
const cohort={...packet,movers,rows:[
  {...a,moves},
  {...a,id:"B",moves:{...moves,price:print(40),shares:print(0)}},
  {...a,id:"C",moves:{...moves,price:print(55),shares:print(12)}},
  {...a,id:"D",moves,start:asOf},
  {...a,id:"E",moves:{...moves,priorShares:print(0,previous),price:null}},
  {...a,id:"F",moves:{...moves,priorPrice:print(3),shares:{...print(1),knownAt:asOf+"T21:30:01Z"}}},
  {...a,id:"G",moves:{...moves,basis:"raw"}},
  {...a,id:"H",moves:{...moves,session:"odd lot"}},
  {...a,id:"I",moves:{...moves,priorPrice:print(1,previous),price:print(0),shares:print(-1)}}]};
const review=run(cohort,asOf);
const list=(table,k)=>Array.from(table,r=>r[k]);
assert.equal(review.outside,1);
assert.deepEqual(list(review.tables.gainers,1),["A","C","B"]);
assert.deepEqual(list(review.tables.gainers,0),[1,1,3]);
assert.deepEqual(list(review.tables.decliners,1),["B","A","C"]);
assert.deepEqual(list(review.tables.volume,1),["A","C","B"]);
assert.deepEqual(list(review.tables.volume,3),[100,-60,-100]);
assert.deepEqual(Array.from(review.tables.volume[0].slice(4,6)),[30,60]);
assert.ok(Math.abs(review.tables.gainers[0][3]-10)<1e-10);
assert.equal(review.tables.gainers[0][6],"Synthetic");
assert.deepEqual(list(review.tables.exclusions,0),["E","F","G","H","I"]);
assert.match(review.tables.exclusions[0][2],/missing/);
assert.match(review.tables.exclusions[0][3],/zero/);
assert.match(review.tables.exclusions[1][2],/session date/);
assert.match(review.tables.exclusions[1][3],/after cutoff/);
assert.match(review.tables.exclusions[2][2],/basis/);
assert.match(review.tables.exclusions[3][2],/session/);
assert.match(review.tables.exclusions[4][2],/invalid/);
assert.deepEqual(Array.from(study.tables.gainers),[]);
const partial=run({...cohort,rows:[{...a,moves:{...moves,priorShares:null}}]},asOf);
assert.equal(partial.tables.gainers.length,1);
assert.equal(partial.tables.volume.length,0);
assert.equal(partial.tables.exclusions[0][2],"Eligible");
for (const observedAt of ["2025-02-30T21:30:00Z",asOf+"T21:30:00",previous+"T21:30:00Z","2025-05-03T01:00:00Z"])
  assert.throws(()=>run({...cohort,movers:{...movers,observedAt}},asOf),/movers/i);
for(const knownAt of [previous+"T21:00:00Z",asOf+"T25:00:00Z","2025-02-31T00:00:00Z",null]){
  const price={...moves.price,knownAt};
  assert.equal(run({...cohort,rows:[{...a,moves:{...moves,price}}]},asOf).tables.gainers.length,0);
}
console.log("B5-012 paired price and volume ranks, publication cutoff, missingness and exclusions passed.");
const ties=run({...cohort,rows:[.10,1,10].map((v,i)=>({...a,id:String(i),moves:{...moves,
  priorPrice:print(v,previous),price:print([.11,1.1,11][i]),
  priorShares:print(v,previous),shares:print([.11,1.1,11][i])}}))},asOf);
for(const key of ["gainers","decliners","volume"])
  assert.deepEqual(list(ties.tables[key],0),[1,1,1]);
for(const [field,extra,key] of [["price",{currency:"EUR"},"gainers"],["shares",{unit:"USD"},"volume"],
  ["price",{session:"night"},"gainers"],["priorShares",{basis:"unadjusted"},"volume"]]){
  const row={...a,moves:{...moves,[field]:{...moves[field],...extra}}};
  assert.equal(run({...cohort,rows:[row]},asOf).tables[key].length,0);
}
console.log("Decimal ratio ties and contradictory field metadata rejected as ranking differences.");
