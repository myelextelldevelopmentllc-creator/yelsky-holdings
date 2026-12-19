const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=vm.createContext({URL});
vm.runInContext(fs.readFileSync("research/investments.js","utf8"),app);
const cik="0000320193";
const link={cik,assignee_id:"A",known:"2024-07-02",start:"2024-01-01",end:"2025-01-01",reviewer:"Fixture",
  url:"https://example.invalid/evidence",decision:"confirmed"};
const patent={patent_id:"12345678",patent_date:"2024-06-01",known:"2024-06-02",patent_title:"Synthetic",
  assignees:[{assignee_id:"A",assignee_organization:"Example"},{assignee_id:"B",assignee_organization:"Example"}]};
const run=(patents=[patent],links=[link],through="2024-07-02")=>app.issuerGrants({patents,links},cik,through);
assert.equal(run().rows.length,1);
assert.equal(run().rows[0].matches.length,1);
assert.equal(run().unresolved,1);
assert.equal(run(undefined,[link,{...link,assignee_id:"B"}]).rows[0].matches.length,2);
assert.equal(run(undefined,[link,{...link,assignee_id:"B"}]).rows.length,1);
assert.equal(run(undefined,[{...link,cik:"0000789019"}]).rows.length,0);
assert.equal(run(undefined,[{...link,end:patent.patent_date}]).rows.length,0);
assert.equal(run(undefined,[{...link,start:patent.patent_date}]).rows.length,1);
assert.equal(run(undefined,undefined,"2024-07-01").rows.length,0);
assert.equal(run(undefined,undefined,"2024-06-01").eligible,0);
assert.throws(()=>run([patent,patent]),/Duplicate/);
assert.throws(()=>run(undefined,[link,link]),/Overlapping/);
assert.throws(()=>run([{...patent,patent_date:"2024-02-30"}]));
for(const bad of [{decision:"proposed"},{start:link.end},{url:"javascript:alert(0)"},{url:"https://name@example.invalid"}])
  assert.throws(()=>run(undefined,[{...link,...bad}]));
console.log("Grant identity, organization links, inclusive start, exclusive end, knowledge dates and invalid evidence passed.");
