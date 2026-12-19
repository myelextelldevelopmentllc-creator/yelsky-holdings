const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const src = fs.readFileSync("research/global_economy.js","utf8");
const {wdiEndpoint,wdiChangeUnit,wdiMembership} = vm.runInNewContext(
  src.slice(0,src.indexOf(";(() =>"))+";({wdiEndpoint,wdiChangeUnit,wdiMembership})");
function change(id, start, end, span=3, oldUpdate="2026-01-01") {
  const index = new Map();
  for (const [period,value,updated] of [["2022",start,oldUpdate],["2025",end,"2026-01-01"]]) {
    if (value!==undefined) index.set(JSON.stringify(["USA",id,period]), {id,code:"USA",period,value,updated});
    index.set(JSON.stringify(["CAN",id,period]),{value:9000,updated});
  }
  return wdiEndpoint(index,"USA",id,"2025",span);
}
for (const id of ["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","NE.TRD.GNFS.ZS","BN.CAB.XOKA.GD.ZS"]) {
  assert.equal(wdiChangeUnit(id),"pp");
  assert.equal(change(id,5,3).value,-2);
  assert.equal(change(id,0,0).value,0);
}
assert.equal(change("BN.CAB.XOKA.GD.ZS",-5,2).value,7);
for (const id of ["NY.GDP.MKTP.CD","NY.GDP.PCAP.CD","TX.VAL.MRCH.CD.WT","TM.VAL.MRCH.CD.WT","SP.POP.TOTL"]) {
  assert.equal(wdiChangeUnit(id),"%");
  assert.equal(change(id,80,100).value,25);
  assert.equal(change(id,80,0).value,-100);
  assert.equal(change(id,0,1).reason,"Nonpositive start");
  assert.equal(change(id,Number.MIN_VALUE,100).value,null);
}
const id="SP.POP.TOTL";
assert.equal(change(id,1,0,0).value,0);
assert.equal(change(id,null,1).reason,"Start unreported");
assert.equal(change(id,1,undefined).reason,"End absent");
assert.equal(change(id,1,null).reason,"End unreported");
assert.equal(change(id,1,100,3,"2026-01-02").reason,"Different updates");
for (const n of [1,5]) assert.equal(change(id,1,100,n).reason,"Start absent");
assert.throws(()=>change(id,1,100,2));
assert.throws(()=>change("Unknown",1,100));
const filters=[{dir:"min",value:25},{dir:"max",value:-1}];
const cpi=change("FP.CPI.TOTL.ZG",0,-1);
for(const [v,expected] of [[100,"Match"],[99,"Outside"],[null,"Missing"]]) {
  assert.equal(wdiMembership([change(id,80,v),cpi],filters),expected);
}
console.log("Ten WDI series passed endpoint, unit, missingness, edition and joint screen checks");
for(const [series,a,b,limit] of [
  ["TM.VAL.MRCH.CD.WT",1250000000,1673000000,33.84],
  ["SL.UEM.TOTL.ZS",10.116,12.006,1.89],
  ["SL.UEM.TOTL.ZS",12.006,10.116,-1.89],
  ["SL.UEM.TOTL.ZS",1e-7,2e-7,1e-7]
]){
  const row=change(series,a,b);
  assert.equal(row.value,limit);
  for (const dir of ["min","max"]){
    assert.equal(wdiMembership([row],[{dir,value:limit}]),"Match");
    const justOutside=limit+(dir==="min"?1:-1)*Math.abs(limit)*Number.EPSILON;
    assert.equal(wdiMembership([row],[{dir,value:justOutside}]),"Outside");
  }
}
assert.equal(wdiMembership([change(id,3,4)],[{dir:"min",value:33.333333333333336}]),"Outside");
console.log("Inclusive decimal cutoffs and adjacent thresholds passed");
