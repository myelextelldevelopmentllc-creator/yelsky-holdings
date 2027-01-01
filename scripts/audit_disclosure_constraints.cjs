const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const fn=vm.runInNewContext(fs.readFileSync("research/investments.js","utf8")+";issuerDisclosures");
const cik="0000320193",base={cik,entity:"Control",linkSource:"Synthetic",linkKnown:"2024-01-01"};
const row={entity:base.entity,id:"A",version:"first",sequence:1,replaces:null,currency:"USD",source:"Control",
  filed:"2025-02-01",known:"2025-02-03",instrument:"S",mapped:"2025-01-01",basis:"NAV"};
const holding={...row,kind:"ETF",public:true,portfolio:"P",period:"2024-12-31",released:"2025-02-02",
  classification:"Synthetic",complete:true,positions:[{security:"S",weightPct:100,shares:20}]};
const congress={...row,kind:"Congress",partyId:"X",action:"Buy",basis:"Direct",date:"2025-01-05",
  low:1001,high:null,chamber:"Senate"};
const run=(analysis,r,props)=>fn({...base,analysis,rows:[r],...props},cik,"2025-03-01");
const permitted={permitted:true,publicOnly:true};
let count=0;
assert.equal(run("Holdings",holding,permitted).rows.length,1);
for(const flag of ["permitted","publicOnly"])for(const val of [false,null,0,"true",[]]){
  const props={[flag]:val};
  assert.throws(()=>run("Holdings",holding,props));
  assert.throws(()=>run("Holdings",{...holding,...props},permitted));
  assert.throws(()=>run("Holdings",{...holding,positions:[{...holding.positions[0],...props}]},permitted));
  count+=3;
}
assert.ok(run("Interests",congress,permitted).rows[0].join(" ").includes("USD 1001"));
for(const currency of [undefined,null,"",["USD"],"usd","US","USD1","ZZZ","EUR"]){
  assert.throws(()=>run("Interests",{...congress,currency},permitted));count++;
}
console.log(JSON.stringify({count,failed:0}));
