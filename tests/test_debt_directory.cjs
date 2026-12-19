const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function debtDirectory("))+";"+ "debtDirectory");
const t="2025-03-01T10:00:00Z", u="2025-03-02T10:30:00Z";
const a={id:"A",version:"1",replaces:null,issuer:"Example",instrument:"TEST",source:"Synthetic",type:"Auction",
  known:t,announced:t,settlement:"2025-03-05",results:null,reopening:true};
const b={...a,version:"2",replaces:"1",known:u,results:u,tendered:310,accepted:100,allocations:[40,30,30],highYieldPct:4.25};
const bond={...a,id:"B",type:"Bond",issue:"2024-01-01",maturity:"2027-01-01",couponPct:5,currency:"USD",seniority:"Senior"};
const event={...a,id:"C",type:"Municipal",instrument:"M",category:"Annual",event:"2025-02-26",filed:t};
assert.equal(run([b,a],t).auctions[0][6],"Pending");
assert.equal(run([a,b],u).auctions[0][9],3.1);
assert.equal(run([bond,event],u,"test").bonds[0][8],"Within term");
assert.equal(run([event],u,"annual").events[0][6],3);
assert.equal(run([event],u,"test").events.length,0);
assert.equal(run([a,b],t).history.length,1);
for(const records of [[b],[a,{...b,allocations:[20,20,20]}],[a,{...b,accepted:0}],[{...a,tendered:5}],
  [{...event,filed:u}],[{...bond,maturity:"2027-02-30"}],[a,{...bond,issuer:"Other"}],[{...a,known:"2026-01-01"}]])
  assert.throws(()=>run(records,u));
console.log("Debt terms, UTC cutoffs, identity, municipal filing lag and competitive allocation checks passed.");
