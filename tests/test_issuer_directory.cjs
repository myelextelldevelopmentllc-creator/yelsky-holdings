const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/scan.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function issuerDirectory("))+";"+ "issuerDirectory");
const p={permitted:true,publicOrganizations:true,through:"2025-03-01"};
const a={id:"A",filed:"2025-02-02",known:"2025-02-03",source:"Fixture",issuer:"Company",date:"2024-12-31"};
const calc=(view,rows,props={})=>run({...p,view,rows,...props},"2025-05-01").rows;
const x={...a,subject:"Other",jurisdiction:"X",scope:"Group",status:"Reported",end:null};
for(const role of ["Competitor","Acquisition","Brand owner","Manufacturer","Distributor","Physical asset"]) {
  assert.equal(calc("Issuer roles",[{...x,role}])[0][1],role);
  assert.equal(calc("Issuer roles",[{...x,role,end:"2025-02-01"}])[0][8],"Ended");
}
const b={...a,instrument:"Bond",principal:100,currency:"USD",couponPct:4,maturity:"2030-01-01",rating:"Test",agency:"Example",action:"Assigned",ratingDate:a.date};
assert.equal(calc("Bonds",[b])[0][8],"Test");
assert.throws(()=>calc("Bonds",[{...b,ratingDate:"2025-03-02"}]),/rating/);
const r={...a,metric:"Water",unit:"m³",scope:"Group",method:"A",value:100};
const old={...r,date:"2023-12-31",id:"Other",value:90};
assert.equal(calc("Sustainability",[r,old])[0][8],10);
assert.equal(calc("Sustainability",[r,{...old,scope:"Site"}])[0][8],null);
console.log("Dated issuer roles, bond rating chronology and same-scope sustainability changes passed.");
