const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const source=fs.readFileSync("research/terminal_shell.js","utf8");
const {annualRule,publishedSEC}=vm.runInNewContext(source+";({annualRule,publishedSEC})");
const proof={tag:"Assets",filed:"2026-10-02",accession:"0000000001-26-000001"};
const row={cik:"1",period_end:"2026-09-30",metrics:{assets:10,revenue:0},owner:"secret",
  evidence:{assets:proof,revenue:{...proof,tag:"Revenues"}}};
const api=publishedSEC({sec_issuers:true,as_of:"2026-10-03",rows:[row]});
const check=(op="at least",threshold=0)=>annualRule(api,"1","revenue","assets",op,threshold);
assert.equal(check().match,true);
assert.equal(check("below").match,false);
assert.equal(check().ratio,0);
assert.ok(!JSON.stringify(check()).includes("secret"));
assert.throws(()=>check("evaluate"),/threshold/);
assert.throws(()=>check("below",Infinity),/threshold/);
assert.throws(()=>annualRule(api,"1","assets","assets","below",1),/different/);
for(const n of [0,-1]) {
  row.metrics.assets=n;
  assert.equal(check().match,null);
  assert.match(check().reason,/positive/);
}
row.metrics.assets=10;
row.evidence.revenue.accession="0000000001-26-000002";
assert.match(check().reason,/different filing/);
row.evidence.revenue.filed="2026-10-03";
assert.equal(check().inputs[0],null);
assert.equal(check().match,null);
console.log("Local rules, equality, absence, cutoff, receipts and private-state isolation passed.");
