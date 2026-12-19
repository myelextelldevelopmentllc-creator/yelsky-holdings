const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const fn=vm.runInNewContext(fs.readFileSync("research/investments.js","utf8")+";issuerDisclosures");
const cik="0000320193", through="2025-05-01";
const base={cik,entity:"TEST",linkSource:"Fixture",linkKnown:"2025-01-20"};
const r={id:"1",entity:base.entity,sequence:1,version:"a",replaces:null,source:"Synthetic",
  filed:"2025-02-01",known:"2025-02-03",currency:"USD"};
const run=(analysis,rows,t=through,h=false)=>fn({...base,permitted:true,publicOnly:true,analysis,rows},cik,t,h);
const seat={...r,party:"Public party",partyId:"D1",role:"Director",mandate:"Board",committee:"Audit",
  organization:"TEST",verified:true,start:"2022-01-01",confirmedThrough:"2024-12-31",end:null};
const outside={...seat,id:"2",organization:"OTHER",start:"2024-05-01",linkEvidence:"Outside filing"};
const boards=(...other)=>run("Appointments",[seat,...other]);
assert.equal(boards(outside).summary[0].slice(-2).join("/"),"2024-05-01/2024-12-31");
assert.equal(boards({...outside,partyId:"D2"}).summary.length,0);
assert.equal(boards({...outside,start:"2025-01-01",confirmedThrough:"2025-01-31"}).summary.length,0);
assert.throws(()=>boards({...outside,verified:false}),/professional/);
assert.throws(()=>boards({...outside,linkEvidence:null}),/professional/);
assert.throws(()=>fn({...base,analysis:"Appointments",rows:[seat]},cik,through),/permission/);
for(const role of ["Executive","Auditor","Legal advisor","Financial advisor","Lender"])
  assert.ok(run("Appointments",[{...seat,role,committee:null}]).rows[0].includes(role));
const total={...r,period:"2024-12-31",scope:"Group",geography:"US",basis:"Headcount",status:"Reported",count:80};
const change={...total,sequence:2,version:"b",replaces:"a",count:85,known:"2025-03-01"};
assert.equal(run("Workforce",[change,total]).rows[0].at(-4),5);
assert.equal(run("Workforce",[change,total],"2025-02-05").rows[0].at(-4),null);
assert.throws(()=>run("Workforce",[{...total,status:"Suppressed"}]),/suppression/);
assert.throws(()=>run("Workforce",[{...total,count:1.5}]),/suppression/);
console.log("Role intervals, public identifiers, outside evidence, workforce totals and withheld counts passed.");
