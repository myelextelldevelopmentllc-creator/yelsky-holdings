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
assert.equal(calc(short).at(-2),"3");
assert.equal(calc({...short,sessions:3}).at(-2),"—");
assert.equal(calc({...short,comparable:false}).at(-2),"—");
assert.throws(()=>calc({...short,volumes:[...short.volumes].reverse()}));
assert.throws(()=>calc({...ats,facilities:[ats.facilities[0],ats.facilities[0]]}));
assert.throws(()=>parse([ats,ats],base.known));
ats.facilities[0].shares=null;
assert.equal(calc(ats).at(-2),"—");
short.volumes.forEach(v=>v.shares=0);
assert.equal(calc(short).at(-1),"Zero volume");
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
