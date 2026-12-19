const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const src=fs.readFileSync("research/brain_decision.js","utf8");
const find=vm.runInNewContext(src.slice(src.indexOf("const ntrsCitations="))+";findNtrsCitations");
const date="2026-11-17", rows=find(date);
assert.equal(rows.length,8);
assert.equal(new Set(rows.map(item=>item.id)).size,8);
for(const item of rows) {
  assert.ok(/^\d{11}$/.test(item.id));
  assert.equal(item.url,"https://ntrs.nasa.gov/citations/"+item.id);
  assert.equal(item.rights,"Work of the US Gov. Public Use Permitted.");
  assert.ok(item.title && item.type && item.published<=item.acquired);
  assert.equal(find(item.acquired,item.id).length,1);
  assert.equal(find(new Date(Date.parse(item.acquired)-86400000).toISOString().slice(0,10),item.id).length,0);
}
assert.equal(find(date,"SOYBEAN  Tucker")[0].id,"19780022696");
assert.equal(find(date,"drought","Conference paper")[0].id,"19800007223");
assert.equal(find(date,"water","Abstract").length,1);
assert.equal(find(date,"2015-01-01","Other").length,2);
assert.equal(find(date,"<script>").length,0);
assert.equal(find(date,"","Video").length,0);
assert.equal(find("2013-08-09").length,0);
assert.throws(()=>find("2021-02-29"));
assert.throws(()=>find(""));
console.log("Eight NASA NTRS citations passed source, rights, filters and catalog cutoff checks.");
