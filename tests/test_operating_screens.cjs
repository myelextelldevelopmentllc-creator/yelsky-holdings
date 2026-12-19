const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const run=vm.runInNewContext(fs.readFileSync("research/scan.js","utf8")+"\noperatingScreens");
const current={end:"2025-12-31",filed:"2026-02-01",source:"Synthetic",ebit:10,operatingNwc:10,ppe:40,
  sales:100,cogs:70,assets:100,currentAssets:30,receivables:12,sga:25,depreciation:5,currentLiabilities:15,longDebt:20,
  continuingIncome:5,cfo:5};
const prior={...current,end:"2024-12-31",filed:"2025-02-01"};
const asOf="2026-03-01";
const a={cik:"0000000001",sector:"operating",sic:"3531",ev:100,evDate:asOf,evSource:"Synthetic",current,prior};
const b={...a,cik:"0000000002",ev:200};
const calc=(rows,cutoff=asOf)=>run({rows,unit:"USD",universe:"Synthetic",asOf},cutoff);
const s=calc([b,a]);
assert.equal(s.ranks[0].sum,2);
assert.equal(s.ranks[1].sum,3);
assert.equal(s.ranks[1].roc,.2);
assert.equal(s.ranks[1].yieldRate,.05);
assert.ok(Math.abs(s.scores[0].score-(-2.480))<1e-9);
assert.ok(Math.abs(calc([{...a,current:{...current,cfo:-5}}]).scores[0].score-(-2.0121))<1e-9);
assert.equal(calc([{...a,ev:0}]).scores.length,1);
assert.equal(calc([{...a,prior:null}]).ranks.length,1);
assert.equal(calc([{...a,prior:null}]).scores.length,0);
for(const sic of ["6021","4911","9999","0000"]) assert.equal(calc([{...a,sic}]).ranks.length,0);
for(const patch of [{evDate:"2026-01-01"},{current:{...current,operatingNwc:-40}},{ev:null}])
  assert.equal(calc([{...a,...patch}]).ranks.length,0);
for(const patch of [{sga:null},{cogs:100},{filed:asOf},{depreciation:0}])
  assert.equal(calc([{...a,current:{...current,...patch}}]).scores.length,0);
assert.throws(()=>calc([a,a]));
assert.throws(()=>calc([a],"2026-02-28"));
console.log("Operating ranks, ties, M-score reference, cash sensitivity, sectors and dated inputs passed.");
