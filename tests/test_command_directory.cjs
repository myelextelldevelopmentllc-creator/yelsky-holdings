const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const search=vm.runInNewContext(fs.readFileSync("research/terminal_shell.js","utf8")+";directoryLookup");
const a={ticker:"AB",exchange:"Venue One",cik:"0000000123",name:"Example"};
const b={...a,ticker:"AB.B"};
const c={...a,exchange:"Venue Two",cik:"0000000456"};
const rows=[a,b,c];
assert.equal(search(rows,"AB").ambiguous,true);
assert.equal(search(rows,"ab@Venue two").rows[0],c);
assert.equal(search(rows,"ab@venue t").count,0);
assert.equal(search(rows,"ab@").count,0);
assert.equal(search(rows,"ab@venue one US EQUITY").rows[0],a);
assert.equal(search(rows,"CIK: 123").ambiguous,true);
assert.equal(search(rows,"CIK 0000000456").rows[0],c);
assert.equal(search(rows,"CIK:12345").count,0);
assert.equal(search(rows,"CIK:12345678901").count,0);
assert.equal(search(rows,"ab.b").count,1);
assert.equal(search(rows,"Example").count,3);
const broad=search(Array.from({length:45},(_,i)=>({...a,ticker:"A"+i})),"Example");
assert.equal(broad.count,45);
assert.equal(broad.rows.length,40);
console.log("CIK padding, symbol ambiguity, exact venue matching, class symbols and bounded results passed.");

const {items,find}=vm.runInNewContext(fs.readFileSync("research/terminal_shell.js","utf8")+
  ";({items:researchDestinations(),find:matchResearchDestination})");
assert.equal(new Set(items.map(i=>i.panel)).size,items.length);
for(const [query,panel,route] of [
  ["coverage issuer","coverage-desk","desk"],
  ["GDP forecast","growth-forecast","desk"],
  ["batch validation","issuer-checks","universe"],
  ["extract SEC","evidence-tables","brain"],
  ["financial question","research-screen","brain"],
  ["balance digest","brain-filing-digest","brain"],
  ["filing alerts","filing-monitor","news"],
  ["airport distance","port-distance","atlas"],
  ["listing crosswalk","entity-crosswalk","identity"],
]) {
  const matches=find(items,query);
  assert.equal(matches.length,1,query);
  assert.equal(matches[0].panel,panel);
  assert.equal(matches[0].route,route);
  assert.equal(matches[0].tab,route==="brain"?"brain":null);
}
console.log("Nine desktop research commands have distinct panels and correct workspace tabs");
