const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const run=vm.runInNewContext(["economic_accounts","release_analysis"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+";releaseAnalysis");
const meta={definition:"Synthetic",adjustment:"NSA"}, r={area:"A",category:"Test",known:"2025-06-01",source:"Synthetic"};
const rows=[];
for(let year=2018;year<=2025;year++) for(const area of ["A","B","C","D","E"])
  rows.push({...r,area,known:(year+1)+"-01-10",period:year,yield:year<=2022?100:110});
const yields={...meta,analysis:"Yield seasons",targetYears:[2024,2023],rows};
const view=(packet,day="2025-06-10")=>run(packet,day).rows;
const [a,b]=view(yields);
assert.equal(a[0],"2023");
assert.equal(a[4],10);
assert.equal(b[5],10);
assert.equal(b[6],-10);
assert.equal(a[7],"0/5");
assert.equal(view(yields,"2025-01-09")[1][3],0);
assert.equal(view(yields,"2025-01-09")[1][5],null);
assert.throws(()=>view({...yields,targetYears:[2025,2025]}));
const changed={...r,period:2020,yield:1e6};
assert.deepEqual(view({...yields,rows:[changed,...rows]}),view(yields));
const p={...r,stage:"Harvested",cropClass:"A",seasonStart:"2024-11-01",seasonEnd:"2025-05-15",
  period:"2025-05-01",confidencePct:80,coveragePct:90,ndvi:.5,progressPct:10};
const crop={...meta,analysis:"Crop progress",rows:[p,{...p,period:"2025-05-08",progressPct:30},
  {...p,stage:"Planted",period:"2025-05-08",progressPct:98}],outcomes:[{...r,period:2025,known:"2025-06-02",yield:4}]};
assert.equal(view(crop)[1][5],20);
assert.equal(view(crop)[2][5],null);
assert.equal(view(crop)[2][14],4);
assert.equal(view(crop,"2025-06-01")[0][14],null);
assert.equal(view({...crop,rows:[p,{...p,period:"2025-05-10"}]})[1][5],null);
for(const change of [{ndvi:1.1},{confidencePct:101},{coveragePct:0},{period:"2025-05-17"},{seasonEnd:"2026-12-30"}])
  assert.throws(()=>view({...crop,rows:[{...p,...change}]}));
const land={...r,period:"2024",landClass:"Dryland",weight:1,valuePerAcre:1000,rentPerAcre:50,stratum:"S",uncertainty:"CV 5%"};
const large={...land,stratum:"L",weight:3,valuePerAcre:2000,rentPerAcre:100};
const file={...meta,analysis:"Farmland",expectedStrata:["S","L"],rows:[land,large]};
assert.equal(view(file)[0][5],1750);
assert.equal(view(file)[0][6],87.5);
assert.equal(view(file)[0][7],5);
for(const patch of [{weight:null},{valuePerAcre:null},{category:"Other"},{period:"2023"},{landClass:"Irrigated"}])
  assert.equal(view({...file,rows:[land,{...large,...patch}]})[0][7],null);
const revision={...large,known:"2025-06-09",rentPerAcre:0};
assert.equal(view({...file,rows:[...file.rows,revision]},"2025-06-08")[0][6],87.5);
assert.equal(view({...file,rows:[...file.rows,revision]})[0][6],12.5);
for(const change of [{weight:0},{stratum:"Unknown"},{period:"2026"},{rentPerAcre:-2},{uncertainty:1}])
  assert.throws(()=>view({...file,rows:[{...land,...change}]}));
console.log("Season and region holdouts, publication isolation, stage coverage, proxy limits, land weights and suppression passed");
