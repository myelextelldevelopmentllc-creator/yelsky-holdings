const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/interface.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function fundDisclosures("))+";"+ "fundDisclosures");
const f={scope:"Class",basis:"Test",from:null,netAssets:1000,shares:100,subscriptions:null,redemptions:null,
  comparable:false,returnPct:null};
const a={authority:"SEC N-PORT",public:true,fund:"F",series:"S",shareClass:"A",source:"Test",name:"Example",
  period:"2025-01-31",filed:"2025-02-01",released:"2025-02-02",known:"2025-02-03",accession:"A",currency:"USD",
  holdings:null,fees:null,risks:null,strategy:null,liquidity:null,leverage:null,flows:f};
const b={...a,period:"2025-02-28",filed:"2025-03-01",released:"2025-03-02",known:"2025-03-03",accession:"B",
  flows:{...f,netAssets:1200,subscriptions:180,redemptions:10,from:a.period,returnPct:4,comparable:true}};
const get=(x=a,y=b)=>run([x,y],b.known,"B")[0].bridge;
assert.equal(get().net,170);
assert.equal(get().market,40);
assert.equal(get().estimate,160);
for(const x of [{...a,currency:"CAD"},{...a,shareClass:"B"},{...a,flows:{...f,scope:"Series"}},{...a,known:"2025-04-01"}])
  assert.equal(get(x).estimate,null);
assert.equal(get(a,{...b,flows:{...b.flows,subscriptions:null}}).net,null);
const money={...a,authority:"SEC N-MFP",category:"Prime",assets:30,wamDays:10,walDays:20};
delete money.flows;
const census={...money,authority:"SEC N-CEN",structure:"Trust",providers:[{name:"Example",role:"Audit",source:"Example"}]};
assert.equal(run([money,census],b.known).length,2);
for(const x of [{...money,wamDays:30},{...census,holdings:[]},{...census,providers:[{}]},{...money,public:false},
  {...a,flows:{...f,redemptions:-1}}]) assert.throws(()=>run([x],b.known));
console.log("Fund scope, historical assets, reported versus estimated cash, release lags, maturity and provider checks passed.");
