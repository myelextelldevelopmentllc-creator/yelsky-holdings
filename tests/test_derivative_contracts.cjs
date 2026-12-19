const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const src=fs.readFileSync("research/interface.js","utf8");
const read=vm.runInNewContext(src.slice(src.indexOf("function derivativeDirectory("))+";derivativeDirectory");
const known="2025-04-01T00:00:00Z", at="2025-04-03T20:00:00Z", cutoff="2025-04-04T10:00:00Z";
const call={kind:"Call",id:"C1",venue:"TEST",underlying:"Sample",currency:"USD",source:"Fixture",
  multiplier:100,series:"Test",expiry:"2025-06-12",listed:"2025-03-01",exercise:"European",strike:115,known};
const put={...call,id:"P1",kind:"Put"};
const future={...call,id:"F1",kind:"Future",strike:null,exercise:null,month:"2025-07"};
const contracts=[future,put,call];
const v={id:"C1",metric:"Volume",count:3,source:"Synthetic",at,known:at};
const p={...v,id:"P1",count:6};
const q={id:"C1",metric:"Quote",bid:0,ask:1.2,feed:"Indicative",currency:"USD",source:"Test",at,known:cutoff};
const observations=[v,p,q,{...p,metric:"Interest",count:0,known:cutoff}];
const data={contracts,observations};
const run=(filters={},t=cutoff)=>read(data,t,filters);
assert.equal(run({},known).rows[0].stats.size,0);
assert.equal(run({},at).rows.find(c=>c.id==="C1").stats.has("Quote"),false);
assert.equal(run({},cutoff).rows.find(c=>c.id==="C1").stats.get("Quote").bid,0);
assert.equal(run({},at).ratios.length,1);
const volume=run().ratios.find(r=>r.metric==="Volume");
assert.equal(volume.ratio,2);
assert.equal(run().ratios.find(r=>r.metric==="Interest").reason,"Incomplete input");
assert.equal(run({kind:"Put"}).ratios[0].reason,"One side only");
assert.equal(run({query:"sample",low:115,high:115}).rows.length,2);
assert.equal(run({start:"2025-06-12",end:"2025-06-12",kind:"Future"}).rows[0].month,"2025-07");
assert.equal(run({query:"P1",high:114}).rows.length,0);
assert.equal(run({query:"TEST"}).rows.length,3);
assert.equal(run({},"2025-03-31T23:59:59Z").rows.length,0);
assert.equal(read({contracts:[{...call,listed:"2025-04-05"}]},cutoff).rows.length,0);
assert.equal(read({contracts,observations:[...observations,{...v,count:4,known:cutoff}]},cutoff)
  .ratios.find(r=>r.metric==="Volume").ratio,1.5);
for(const [override,reason] of [[{source:"Other"},"Mixed times or sources"],
  [{at:"2025-04-02T20:00:00Z"},"Mixed times or sources"],[{count:0},"Zero calls"]]) {
  const r=read({contracts,observations:[{...v,...override},p]},cutoff).ratios[0];
  assert.equal(r.reason,reason);
  assert.equal(r.ratio,null);
}
for(const override of [{series:"Adjusted"},{multiplier:50},{exercise:"American"},{currency:"EUR"},{venue:"OTHR"}]) {
  const r=read({contracts:[call,{...put,...override}],observations},cutoff);
  assert.equal(r.ratios.some(x=>x.ratio!==null),false);
}
for(const f of [{low:-1},{low:2,high:1},{end:"2025-02-29"},{start:"2025-02-02",end:"2025-02-01"},{kind:"Unknown"}])
  assert.throws(()=>run(f));
for(const bad of [{contracts:[call,call]},{contracts:Array(2001).fill(call)},{contracts,observations:[q,q]},
  {contracts,observations:Array(6001).fill(v)},...[
    {...call,strike:null},{...call,expiry:"2025-02-30"},{...future,month:"2025-00"},
    {...future,strike:100},{...call,multiplier:0},{...call,known:"2025-04-01"}
  ].map(c=>({contracts:[c]})),...[
    {...v,id:"F1"},{...v,id:"Other"},{...v,count:-1},{...v,count:null},{...v,known},
    {...q,bid:2},{...q,feed:"live"},{...q,currency:"EUR"},{...q,ask:null}
  ].map(o=>({contracts,observations:[o]}))]) assert.throws(()=>read(bad,cutoff));
console.log("Contract terms, filters, clocks, quotes, activity revisions, coverage, mixed sources, ratios and caps passed");
