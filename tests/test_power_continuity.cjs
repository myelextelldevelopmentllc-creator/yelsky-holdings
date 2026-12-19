const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const choose=vm.runInNewContext(fs.readFileSync("research/indicators.js","utf8")+";residentialDisplay");
const table={release:"2026-11-24",points:[["2026-09",18.17]]};
const display=(rows,today="2026-12-19",stamp=today)=>choose(rows,stamp,today,table);
for(const bad of [null,[],[null],[["2026-13",20]],[["2026-10","18"]],[["2026-10",0]],
  [["2026-10",Infinity]],[["2026-10",1000]],[["2027-01",17]],[["2026-08",19]],
  [["2026-10",17],["2026-10",18]],[["2026-11",18],["2026-10",17]],
  [["2026-10",18,"bad"]],Array(7).fill(["2026-10",18])]) {
  assert.equal(display(bad).reference,true);
  assert.equal(display(bad).rows,table.points);
}
assert.equal(display(null,"2026-11-23").rows.length,0);
assert.equal(display(null,"2026-11-24").reference,true);
const fresh=[["2026-10",18.41]];
assert.equal(display(fresh).reference,false);
assert.equal(display(fresh).rows,fresh);
assert.equal(display(fresh,"2026-12-19","2026-09-30").reference,true);
assert.equal(display(fresh,"2026-12-19","invalid").reference,true);
assert.equal(display([["2026-09",18.12]]).reference,false);
console.log("Residential price fallback, issue date, malformed refresh and recovery passed.");
