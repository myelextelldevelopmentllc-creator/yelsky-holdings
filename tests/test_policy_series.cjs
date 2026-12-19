const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/workbench.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function tradeExposure("))+";"+ "tradeExposure");
const p={permitted:true,edition:"v1",method:"Test",unit:"USD million"};
const a={id:"A",published:"2025-02-02",known:"2025-02-03",source:"Fixture",year:2024};
const calc=(mode,rows,props={},date="2025-05-01")=>run({...p,mode,rows,...props},date).rows;
const t={...a,origin:"A",destination:"B",hs:"010001",customsValue:100,start:"2025-01-01",end:null,ratePct:5};
const assumptions={shockRatePct:20,volumeChangePct:-10,passThroughPct:50};
const tariff=(...rows)=>calc("Tariffs",rows,assumptions);
assert.equal(tariff(t)[0][8],6.5);
assert.throws(()=>tariff(t,{...t,id:"B"}),/Overlapping/);
assert.equal(tariff({...t,end:"2025-04-30"}).length,0);
const v={...a,area:"A",series:"Governance",month:"2025-01",value:60};
for(const series of ["Governance","Uncertainty","Geopolitical risk"])
  assert.equal(calc("Policy",[{...v,series},{...v,series,month:"2024-12",value:61,id:"B"}])[0][4],-1);
const s={...t,authority:"Example",program:"Notice",jurisdiction:"X",status:"Published"};
assert.equal(calc("Sanctions notices",[s])[0][7],"Within dates");
assert.equal(calc("Sanctions notices",[{...s,start:"2025-06-01"}])[0][7],"Future");
console.log("HS6 dates, overlapping schedules, volume, pass-through, index differences and program dates passed.");
