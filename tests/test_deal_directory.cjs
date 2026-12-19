const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/model_suite.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function dealDirectory("))+";"+ "dealDirectory");
const party={id:"B1",name:"Synthetic bank",role:"Lead",source:"Schedule"};
const a={id:"A",version:"v1",replaces:null,type:"Acquisition",issuer:"I",name:"Example",source:"Notice",
  currency:"USD",status:"Completed",event:"2025-01-01",filed:"2025-01-02",known:"2025-01-03",parties:[party,{...party,id:"B2",name:"Other"}],
  target:"T",financialDate:"2024-12-31",basis:"LTM",ev:100,ebitda:10};
const b={...a,version:"v2",replaces:"v1",known:"2025-02-01",ev:120};
const analyze=(rows,type=a.type,q="")=>run(rows,b.known,type,q);
assert.equal(run([b,a],a.known,a.type).median,10);
const result=analyze([b,a]);
assert.equal(result.median,12);
assert.equal(result.scores[1].value,60);
assert.equal(result.scores[1].rank,1);
assert.equal(analyze([a,{...a,id:"C",ev:null}]).scores[0].rank,null);
assert.equal(analyze([a,{...a,id:"C",basis:"Forward"}]).median,null);
assert.equal(analyze([a,{...a,id:"C",ev:40}]).median,7);
assert.equal(analyze([{...a,status:"Withdrawn"}]).scores.length,0);
assert.equal(analyze([{...a,ebitda:0}]).median,null);
assert.equal(analyze([a],a.type,"B2").list.length,1);
for(const type of ["IPO","Secondary"]){
  const x=analyze([{...a,type,price:8,primary:10,selling:3}],type);
  assert.equal(x.list[0].values[3],80);
  assert.equal(x.list[0].values[4],24);
  assert.equal(x.scores[0].value,52);
}
assert.equal(analyze([{...a,type:"Buyback",authorized:100,spent:40,shares:5}],"Buyback").list[0].values[3],8);
for(const bad of [b,{...a,known:"2025-02-30"},{...a,parties:[party,party]},{...a,financialDate:b.known},{...a,ev:-1}])
  assert.throws(()=>analyze([bad]));
console.log("Transaction versions, cutoffs, comparability, roles, ties, gross proceeds and buyback checks passed.");
