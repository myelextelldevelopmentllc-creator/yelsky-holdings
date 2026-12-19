const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const make=vm.runInNewContext(fs.readFileSync("research/terminal_shell.js","utf8")+";publishedSEC");
const proof={filed:"2026-01-09",tag:"Revenues",accession:"0000000002-26-123456",secret:"hidden"};
const row={cik:"2",period_end:"2025-12-31",metrics:{revenue:0},evidence:{revenue:proof},name:"hidden"};
const report={as_of:"2026-01-10",sec_issuers:2,rows:[row,row,{cik:"1"}]};
const api=make(report);
assert.throws(()=>make({...report,sec_issuers:0}));
assert.equal(api.count,2);
assert.equal(api.list(1,1)[0],"0000000002");
assert.throws(()=>api.list(0,101));
assert.throws(()=>api.annual(2,"revenue"));
assert.throws(()=>api.annual("2","__proto__"));
assert.equal(api.annual("1","revenue"),null);
const fact=api.annual("0000000002","revenue");
assert.equal(fact.value,0);
assert.ok(!JSON.stringify(fact).includes("hidden"));
assert.match(fact.index,/data\/2\/000000000226123456\/0000000002-26-123456-index.htm$/);
fact.value=500;
assert.equal(api.annual("2","revenue").value,0);
for(const filed of ["2025-12-30","2026-01-10","2026-01-11","2026-02-30",null]){
  proof.filed=filed;
  assert.equal(api.annual("2","revenue"),null);
}
console.log("Issuer paging, cutoff, SEC evidence allowlist, isolation, zero and missing fields passed");
