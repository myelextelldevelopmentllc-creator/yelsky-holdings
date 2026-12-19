const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const fn=vm.runInNewContext(fs.readFileSync("research/investments.js","utf8")+";issuerDisclosures");
const cik="0000320193", through="2025-05-01";
const base={cik,entity:"TEST",linkSource:"Fixture",linkKnown:"2025-01-20"};
const r={id:"1",entity:base.entity,sequence:1,version:"a",replaces:null,source:"Synthetic",
  filed:"2025-02-01",known:"2025-02-03",currency:"USD"};
const run=(analysis,rows,t=through,h=false)=>fn({...base,permitted:true,publicOnly:true,analysis,rows},cik,t,h);
const notice={...r,kind:"Notice",reference:"Notice 1",agency:"Agency",status:"Open",naics:"123456",
  deadline:"2025-03-01",relevance:"Analyst sector match"};
const edit={...notice,sequence:2,version:"b",replaces:"a",known:"2025-03-02",deadline:"2025-04-01"};
const sample=run("Procurement",[edit,notice]);
assert.ok(sample.rows[0].includes("deadline"));
assert.ok(sample.rows[0].includes("Past date · verify status"));
assert.equal(run("Procurement",[edit,notice],"2025-03-01").rows[0][8],"2025-03-01");
assert.throws(()=>run("Procurement",[notice,{...notice,id:"2"}]),/Duplicate/);
assert.throws(()=>run("Procurement",[{...notice,naics:"12"}]),/NAICS/);
const award={...r,kind:"Contract",agency:"Agency",reference:"X",awarded:"2025-01-20",recipientId:"ORG",
  amount:80,status:"Active",program:"Public program"};
const fix={...award,sequence:2,replaces:"a",version:"b",amount:30};
assert.equal(run("Procurement",[fix,award]).rows[0].at(-4),-50);
assert.throws(()=>run("Procurement",[award,{...fix,recipientId:"New"}]),/recipient/);
const spend={...r,kind:"Lobbying",organizationId:"ORG",authority:"Public register",topic:"Policy",
  start:"2024-01-01",end:"2024-12-31",amount:2000};
assert.equal(run("Public affairs",[spend]).rows[0].at(-5),2000);
const group={...spend,kind:"Committee aggregate"};
assert.throws(()=>run("Public affairs",[group]),/organization/);
assert.equal(run("Public affairs",[{...group,aggregate:true,amount:null}]).rows[0].at(-5),null);
console.log("Notice versions, deadlines, recipient identity, contract changes and organization aggregates passed.");
