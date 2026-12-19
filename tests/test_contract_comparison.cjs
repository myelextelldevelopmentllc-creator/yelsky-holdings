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
const peer="0000789019", shock="0000000111", intermediary="0000000222", third="0000000333";
const filters={cik:a.cik,through:"2024-01-05",dimension:"country",direction:"purchase"};
const first={...a,basis:"Synthetic",complete:true,partyCik:shock,linkCitation:"Test"};
const second={...first,id:"P2",partyCik:intermediary,value:300,country:"GB"};
const rows=[first,second,{...first,cik:peer,value:500},{...first,cik:intermediary,value:200},
  {...second,cik:intermediary,partyCik:third,value:300}];
const run=(data=rows,pct=50,options=filters)=>box.TM.contractComparison(data,options,peer,shock,pct);
const result=run();
assert.equal(result.comparisons[0].deltaPp,-75);
assert.equal(result.comparisons[1].deltaPp,null);
assert.equal(result.scenarios[0].direct,12.5);
assert.equal(result.scenarios[0].indirect,15);
assert.equal(result.scenarios[0].total,27.5);
assert.equal(result.scenarios[1].total,50);
assert.equal(result.sources.length,3);
assert.equal(run(rows,0).scenarios[0].total,0);
assert.equal(run(rows.slice(0,3)).scenarios[0].indirect,null);
for (const change of [{complete:false},{value:null},{partyCik:null},{linkCitation:""},{value:0,complete:false}]) {
  const altered=[{...first,...change},...rows.slice(1)];
  assert.equal(run(altered).scenarios[0].total,null);
}
for (const change of [{partyCik:a.cik},{basis:"Annual"},{value:null},{linkCitation:null}])
  assert.equal(run([...rows.slice(0,4),{...rows[4],...change}]).scenarios[0].indirect,null);
const foreign=rows.map((r,i)=>i>=3?{...r,currency:"EUR"}:r);
assert.equal(run(foreign).scenarios[0].indirect,null);
assert.throws(()=>run(rows,101));
assert.throws(()=>run(rows,NaN));
assert.throws(()=>run(rows,5,{...filters,sole:true}));
assert.throws(()=>run(rows,5,{...filters,query:"US"}));
assert.throws(()=>run(rows,5,{...filters,through:"2024-01-04"}));
assert.throws(()=>run(rows,5,{...filters,cik:peer}));
assert.throws(()=>run([{...first,basis:"Different"},...rows.slice(1)]));
console.log("Same-currency CIK comparisons, weighted two-level scenario, cycle and evidence controls passed");
