const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const fn=vm.runInNewContext(fs.readFileSync("research/investments.js","utf8")+";issuerDisclosures");
const cik="0000320193", through="2025-05-01";
const base={cik,entity:"TEST",linkSource:"Fixture",linkKnown:"2025-01-20"};
const r={id:"1",entity:base.entity,sequence:1,version:"a",replaces:null,source:"Synthetic",
  filed:"2025-02-01",known:"2025-02-03",currency:"USD"};
const run=(analysis,rows,t=through,h=false)=>fn({...base,permitted:true,publicOnly:true,analysis,rows},cik,t,h);
const buy={...r,kind:"Insider",partyId:"A",instrument:"Class A",date:"2025-01-02",mapped:"2025-01-01",
  action:"Buy",basis:"Direct",quantity:10,after:20,openMarket:true};
const later={...buy,id:"2",date:"2025-01-31",partyId:"B"};
const check=(overrides)=>run("Interests",[buy,{...later,...overrides}]);
assert.equal(check({}).summary[0].join("|"),"Class A|Buy|2025-01-02|2025-01-31|2|2");
for(const item of [{partyId:"A"},{instrument:"B"},{date:"2025-02-01"},{action:"Sell"},{openMarket:false}])
  assert.equal(check(item).summary.length,0);
const fix={...later,action:"Other",sequence:2,replaces:"a",version:"b",known:"2025-04-01"};
assert.equal(run("Interests",[fix,buy,later]).summary.length,0);
assert.equal(run("Interests",[fix,buy,later],"2025-03-31").summary.length,1);
const major={...buy,kind:"Major holder",action:"Position",percent:5,intent:"Filed purpose"};
assert.ok(run("Interests",[major]).rows[0].includes(5));
assert.throws(()=>run("Interests",[{...major,percent:101}]),/stake/);
const filing={...buy,kind:"Congress",chamber:"Senate",low:1001,high:null};
assert.match(run("Interests",[filing]).rows[0].at(-5),/upper unavailable/);
assert.throws(()=>run("Interests",[{...filing,high:1000}]),/bounds/);
assert.throws(()=>check({mapped:"2025-05-02"}),/mapping/);
console.log("Directional 30-day windows, identity, amended trades, disclosed stake and range limits passed.");
