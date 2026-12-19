const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const match=vm.runInNewContext(fs.readFileSync("research/workbench.js","utf8")+";commodityMatches");
const q={source:"HS",edition:"2017",target:"HS",destination:"2022",valid:"2022-01-01",through:"2022-02-01",original:"010001"};
const row={...q,converted:"010002",start:"2022-01-01",end:null,known:"2022-01-01",relation:"partial",citation:"Fixture"};
const rows=[row,{...row,converted:"010003",known:"2022-02-01"},{...row,original:"010004"}];
const result=match(rows,q);
assert.equal(result.targets,2);
assert.ok(result.shared && result.qualified);
assert.equal(result.rows[0].origins,2);
for(const change of [{edition:"2022",destination:"2017"},{original:"10001"},{valid:"2021-12-31"},{target:"SITC"}])
  assert.equal(match(rows,{...q,...change}).targets,0);
assert.equal(match(rows,{...q,through:"2022-01-31"}).targets,1);
assert.equal(match([{...row,end:row.start}],q).targets,1);
assert.equal(match([{...row,end:row.start}],{...q,valid:"2022-01-02"}).targets,0);
for(const change of [{converted:10002},{end:"2022-02-29"},{original:"=test"},{relation:"assumed"}])
  assert.throws(()=>match([{...row,...change}],q));
console.log("Versioned forward mappings, leading zeros, split and shared targets, date boundaries and malformed rows passed");
