// Synthetic row identity checks against the local worksheet readers.
const vm=require("node:vm"), fs=require("node:fs"), assert=require("node:assert/strict");
const read=n=>fs.readFileSync("research/"+n+".js","utf8");
const macro=vm.runInNewContext(read("connected")+";macroEvidence");
const code=read("global_economy");
const district=vm.runInNewContext(code.slice(0,code.indexOf(";(() =>"))+";customsDistricts");
const base={release:"2025-05-01",vintage:"2025-05-02",citation:"Controlled input"};
let passed=0;
const failures=[];
function test(name,check) {try {check();passed++;}catch(e){failures.push([name,e.message]);}}
function verify(packet,row,changes) {
  const run=data=>macro({...packet,rows:[data]},"2026-12-31");
  test(packet.source+" original",()=>assert.equal(run(row).rows.length,1));
  for(const [key,value] of Object.entries(changes)) {
    const altered={...row,[key]:value};
    test(packet.source+" "+key,()=>assert.throws(()=>run(altered)));
    test("future "+key,()=>assert.equal(run({...altered,vintage:"2027-01-01"}).rows.length,0));
    if (Object.hasOwn(packet,key)) test("matching "+key,()=>assert.equal(run({...row,[key]:packet[key]}).rows.length,1));
  }
}
verify({source:"WFE",series:"Trading value",scope:"Synthetic",unit:"USD millions",adjustment:"NSA"},
  {...base,period:"2025-01",region:"USA",value:125},
  {unit:"EUR millions",currency:"EUR",series:"Domestic listings",adjustment:"SA",source:"Other",scope:"Other"});
for (const source of ["ZBP","CBP"]) verify({source,naicsEdition:"2022",geographyVintage:"2023",coverage:"Synthetic"},
  {...base,area:"01003",year:2022,naics:"44-45",employment:100,establishments:10,withheld:[],payroll:28},
  {naicsEdition:"2017",geographyVintage:"2022",coverage:"Elsewhere"});
verify({source:"PSEO",dollarYear:2016,coverage:"Synthetic"},
  {...base,institution:"Example",degree:"Test",cip:"0010",cohort:"2006-2008",horizon:5,median:40000,employed:130,withheld:[]},
  {dollarYear:2024,currency:"GBP"});
const report={source:"USITC DataWeb",unit:"USD",basis:"Customs",flow:"general imports",edition:"HS2022"};
const row={district:"06",month:"2025-01",product:"010101",partner:"CAN",known:"2025-02-04",citation:"Test",value:80};
const parse=x=>district({...report,rows:[x]},"2025-03-01",new Set(["CAN"]));
for(const release of ["2025-02-01","2025-02-04"]) test(release,()=>assert.doesNotThrow(()=>parse({...row,release})));
for(const release of ["2025-12-10","2025-02-29","2025-01-31",null])
  test(String(release),()=>assert.throws(()=>parse({...row,release})));
console.log(JSON.stringify({passed,failed:failures.length,failures},null,2));
if (failures.length) process.exitCode=1;
