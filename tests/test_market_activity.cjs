const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const source=fs.readFileSync("research/desk.js","utf8");
const parse=vm.runInNewContext(source.slice(source.indexOf("function activityRows("))+";activityRows");
const base={source:"Synthetic",id:"Test",universe:"Fixture",end:"2026-01-02",published:"2026-01-03",known:"2026-01-05"};
const ats={...base,kind:"ats",complete:true,facilities:[{name:"A",shares:200,trades:4},{name:"B",shares:200,trades:2}]};
const short={...base,kind:"short",start:"2026-01-01",sessions:2,interest:600,comparable:true,calendar:"Synthetic",basis:"raw",
  volumes:[{date:"2026-01-01",shares:100},{date:base.end,shares:300}]};
const calc=r=>parse([r],base.known)[r.kind][0];
assert.equal(parse([ats],base.published).ats.length,0);
assert.equal(calc(ats).at(-2),"5,000");
assert.equal(calc({...ats,complete:false}).at(-2),"—");
// A label and a true boolean do not establish a comparable window.
assert.equal(calc(short).at(-2),"—");
assert.equal(calc({...short,calendar:"Unverified calendar",basis:"No matching split history"}).at(-3),"—");
const span={...base,source:"Dated fixture",start:short.start,complete:true};
const calendar={...span,calendar:short.calendar,dates:short.volumes.map(v=>v.date)};
const splits={...span,events:[]};
Object.assign(short,{sessionEvidence:calendar,splitEvidence:splits});
assert.equal(calc(short).at(-2),"3");
assert.equal(calc(short).at(-3),"200");
assert.equal(calc({...short,interest:0}).at(-2),"0");
const withheld=r=>{
  const x=calc(r);
  assert.deepEqual(Array.from(x.slice(-3,-1)),["—","—"]);
};
for(const key of ["sessionEvidence","splitEvidence"]){
  for(const change of [{id:"Other"},{universe:"Other"},{start:base.end},{end:short.start},
      {complete:false},{source:" "},{published:"not dated"},{known:"2026-01-04",published:"2026-01-05"},
      {known:"2026-01-06"},{published:"2026-01-01"}]){
    withheld({...short,[key]:{...short[key],...change}});
  }
  withheld({...short,[key]:null});
}
for(const dates of [[],[base.end,short.start],[short.start,short.start],[short.start,"2026-01-03"]])
  withheld({...short,sessionEvidence:{...calendar,dates}});
withheld({...short,sessionEvidence:{...calendar,calendar:"Another schedule"}});
withheld({...short,basis:"No matching split history"});
const event={date:base.end,numerator:2,denominator:1};
const adjusted={...short,basis:"end-date shares",splitEvidence:{...splits,events:[event]},
  volumes:[{date:short.start,rawShares:100,shares:200},{date:base.end,rawShares:300,shares:300}]};
assert.equal(calc(adjusted).at(-2),"2.4");
assert.equal(calc(adjusted).at(-3),"250");
withheld({...adjusted,basis:"raw"});
withheld({...adjusted,volumes:short.volumes});
withheld({...adjusted,volumes:[adjusted.volumes[0],{...adjusted.volumes[1],shares:600}]});
for(const events of [null,[event,event],[{...event,date:"2025-12-31"}],[{...event,numerator:0}],
   [{...event,denominator:0}],[{...event,numerator:3}],[{...event,numerator:1.5}]])
  withheld({...adjusted,splitEvidence:{...splits,events}});
const reverse={...adjusted,splitEvidence:{...splits,events:[{...event,numerator:1,denominator:2}]},
  volumes:[{date:short.start,rawShares:800,shares:400},adjusted.volumes[1]]};
assert.equal(calc(reverse).at(-3),"350");
const tiny={...short,interest:1,volumes:short.volumes.map(v=>({...v,shares:10**9}))};
assert.equal(Number(calc(tiny).at(-2)),1e-9);
const many={...short,sessions:3,start:"2025-12-31",basis:"end-date shares",
  volumes:[{date:"2025-12-31",rawShares:180,shares:120},{date:short.start,rawShares:180,shares:60},
    {date:base.end,rawShares:300,shares:300}],
  sessionEvidence:{...calendar,start:"2025-12-31",dates:["2025-12-31",short.start,base.end]},
  splitEvidence:{...splits,start:"2025-12-31",events:[{...event,date:short.start},{...event,numerator:1,denominator:3}]}};
assert.equal(calc(many).at(-2),"3.75");
withheld({...many,splitEvidence:{...many.splitEvidence,events:[...many.splitEvidence.events].reverse()}});
const delayed={...short,splitEvidence:{...splits,known:"2026-01-06"}};
withheld(delayed);
assert.equal(parse([delayed],"2026-01-06").short[0].at(-2),"3");
assert.equal(calc(short).at(-2),"3");
assert.equal(calc({...short,sessions:3}).at(-2),"—");
assert.equal(calc({...short,comparable:false}).at(-2),"—");
assert.throws(()=>calc({...short,volumes:[...short.volumes].reverse()}));
assert.throws(()=>calc({...ats,facilities:[ats.facilities[0],ats.facilities[0]]}));
assert.throws(()=>parse([ats,ats],base.known));
ats.facilities[0].shares=null;
assert.equal(calc(ats).at(-2),"—");
const zeroVolumes=short.volumes.map(v=>({...v,shares:0}));
assert.equal(calc({...short,volumes:zeroVolumes}).at(-1),"Zero volume");
assert.throws(()=>calc({...base,kind:"otc",market:"ATS"}));
assert.throws(()=>calc({...base,kind:"debt",volume:-10}));
console.log("ATS concentration, suppressed fields, volume windows, cutoffs, duplicates and market validation passed");

for (const [shares,trades,expected] of [
  [null,null,["—","—"]],[0,null,["0","—"]],[null,0,["—","0"]],[0,0,["0","0"]]
]) {
  const row=calc({...ats,facilities:[{name:"Only",shares,trades}]});
  assert.deepEqual(Array.from(row.slice(7,10)),[...expected,"—"]);
  assert.equal(row.at(-1),shares===null || trades===null?"Suppressed · partial":"Complete per input");
}
assert.deepEqual(Array.from(calc(ats).slice(7,10)),["200","6","—"]);

// Keep the four-place display exact for ties, large counts and tiny ratios.
function volumeWindow(interest, shares) {
  return calc({...many, interest, basis:"raw", splitEvidence:{...many.splitEvidence,events:[]},
    volumes:many.volumes.map(({date},i)=>({date,shares:shares[i]}))});
}
assert.deepEqual(Array.from(volumeWindow(70000,[10000000,13000000,17000000]).slice(-3,-1)),
  ["13,333,333.3333","0.0053"]);
assert.equal(volumeWindow(Number.MAX_SAFE_INTEGER,[2,3,9]).at(-2),"1,930,114,126,015,926.6429");
assert.equal(volumeWindow(1,[1,1,Number.MAX_SAFE_INTEGER-2]).at(-3),"3,002,399,751,580,330.3333");
assert.equal(volumeWindow(1,[40000,40000,40000]).at(-2),"2.5000e-5");
assert.equal(volumeWindow(1,[10000,10000,10000]).at(-2),"0.0001");
assert.throws(()=>calc({...short,volumes:[null]}),/Check dates, units, coverage or duplicates on row 1/);

// Known date gates availability. A late copy cannot displace a newer publication.
const revision={...short,published:"2026-01-06",known:"2026-01-06",interest:1200};
const lagged={...short,known:"2026-01-07",interest:800};
for(const rows of [[revision,lagged],[lagged,revision]]){
  const early=parse(rows,"2026-01-06").short;
  assert.equal(early.length,1);
  assert.equal(early[0].at(-2),"6");
  const all=parse(rows,"2026-01-07").short;
  assert.equal(all[0][3],revision.published);
  assert.match(all[0].at(-1),/Latest supplied publication/);
  assert.match(all[1].at(-1),/Earlier publication/);
}
const collision=parse([short,lagged],"2026-01-07").short;
assert.equal(collision.length,2);
for(const row of collision){
  assert.equal(row.at(-2),"—");
  assert.match(row.at(-1),/Unresolved publication/);
}
// Two windows or publications can enter the research system on one day.
const backfill={...short,known:revision.known};
const shorter={...revision,start:short.end,sessions:1,volumes:short.volumes.slice(-1),
  sessionEvidence:{...calendar,start:short.end,dates:[short.end]},
  splitEvidence:{...splits,start:short.end,events:[]}};
for(const rows of [[revision,backfill,shorter],[shorter,backfill,revision]]){
  const arriving=parse(rows,revision.known).short;
  assert.equal(arriving.length,3);
  assert.deepEqual(Array.from(arriving,r=>r.at(-2)).sort(),["3","4","6"]);
  assert.equal(parse(rows,short.known).short.length,0);
}
assert.throws(()=>parse([backfill,{...backfill,interest:200}],backfill.known),/duplicates/);
