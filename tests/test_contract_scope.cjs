const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert/strict");
const box = {URL};
vm.createContext(box);
vm.runInContext(
  fs.readFileSync("research/terminal_math.js", "utf8") +
    ";globalThis.TM=TerminalMath;",
  box,
);
const a = {cik:"0000320193",party:"Fictional",id:"P1",direction:"purchase",start:"2024-01-01",
  end:"2025-01-01",known:"2024-01-02",reviewed:"2024-01-05",reviewer:"Analyst",status:"confirmed",
  citation:"Contract section 3",url:"https://example.invalid/a",currency:"USD",value:100,
  sourcing:"sole",country:"US",commodity:"Copper",regulation:"Rule 1",transport:"Rail",government:"Local"};
const b = {...a,id:"P2",value:300,country:"GB",sourcing:null};
const data = [a,b,{...b,id:"P3",value:null,country:null},{...b,id:"P4",currency:"CAD"}];
const options = {cik:a.cik,through:"2024-01-05",direction:"purchase",dimension:"country"};
const run = (rows, opts={}) => box.TM.contractScope(rows,{...options,...opts});
const result = run(data);
assert.equal(result.selected.length,4);
assert.equal(result.selected[0].duration,366);
assert.equal(result.selected[0].remaining,362);
assert.equal(result.groups[0].share,0.25);
assert.equal(result.groups[1].share,0.75);
assert.equal(result.groups[2].value,null);
assert.equal(result.groups[2].share,null);
assert.equal(result.groups[3].share,1);
assert.equal(run(data,{sole:true}).selected.length,1);
assert.equal(run(data,{query:"p4"}).selected.length,1);
for (const dimension of ["commodity","transport","regulation","government","currency","party","sourcing"])
  assert.equal(run([a],{dimension}).groups[0].key,a[dimension]);
for (const through of ["2024-01-01","2024-01-04","2025-01-01"])
  assert.equal(run(data,{through}).selected.length,0);
assert.equal(run(data,{direction:"sale"}).selected.length,0);
assert.equal(run(data,{cik:"0000000002"}).selected.length,0);
assert.equal(run([{...a,value:0}]).groups[0].share,null);
assert.throws(() => run([a,b,b]), /Duplicate/);
for (const patch of [{start:"2024-02-31"},{end:a.start},{known:"2024-01-06"},{status:"revoked"},
                     {url:"javascript:alert(1)"},{url:"https://user@example.invalid"},{value:-1},
                     {value:Infinity},{reviewer:""},{sourcing:"inferred"},{currency:"?"}])
  assert.throws(() => run([{...a,...patch}]));
console.log("Contract value, duration, mixed currencies, eight groupings, citations, coverage, review state, filters and cutoff passed.");
