const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {identity,history}=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+
  ";({identity:auditorIdentity,history:auditorHistory})");
// Reported values in SEC accession 0000064040-26-000013, R2.htm.
// The context and synthetic histories below are test inputs.
const fields=Object.entries({AuditorName:"ERNST & YOUNG LLP",AuditorLocation:"New York, New York",AuditorFirmId:"42"})
  .map(([tag,value])=>({tag,value,ref:"annual",ns:"http://xbrl.sec.gov/dei/2025",start:"2025-01-01"}));
const firm=identity(fields);
assert.equal(firm.id,"42");
assert.equal(firm.location,"New York, New York");
assert.equal(identity([...fields,...fields]).name,firm.name);
assert.equal(identity([]).reason,"No eligible auditor facts");
assert.equal(identity(fields.slice(1)).reason,"Incomplete auditor facts");
for (const update of [{ns:"other"},{ref:"other"},{start:"2024-01-01"}])
  assert.equal(identity([...fields,{...fields[0],...update}]).reason,"Multiple auditor contexts");
assert.equal(identity([...fields,{...fields[2],value:"99"}]).reason,"Conflicting auditor facts");
for (const value of ["042","+42","42.0","42a","0","1".repeat(21)])
  assert.equal(identity([fields[0],fields[1],{...fields[2],value}]).reason,"Invalid auditor facts");
const row={cik:"111",period:"2024-12-31",filed:"2025-02-10",form:"10-K",auditor:{...firm,start:"2024-01-01"}};
const next={...row,period:"2025-12-31",filed:"2026-02-10",auditor:firm};
const status=(a,b)=>history([b,a])[1].status;
assert.equal(status(row,next),"Same firm ID");
assert.equal(status(row,{...next,auditor:{...firm,id:"101"}}),"Different firm ID");
assert.equal(status(row,{...next,auditor:{...firm,name:"Another name"}}),"Same ID · details differ");
for(const change of [{form:"10-K/A"},{period:"2024-12-30"},{cik:"222"},{auditor:identity([])},{filed:next.filed}])
  assert.equal(status({...row,...change},next),"No comparable prior period");
const versions=history([row,next,{...row,form:"10-K/A",filed:"2025-03-01"}]);
assert.equal(versions[0].status,"Review filing versions");
assert.equal(versions[1].status,"Review filing versions");
assert.equal(versions[2].status,"No comparable prior period");
console.log("Auditor identity, namespace, ambiguity, annual continuity, dates and version checks passed");
