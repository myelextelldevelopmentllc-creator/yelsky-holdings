const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const parse=vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+";disclosureRows");
const a={published:"2026-01-01",known:"2026-01-03",source:"Fixture",issuer:"Example",document:"A",anchor:"p. 6",
  original:"原文",english:"Original",englishKnown:"2026-01-04",englishAnchor:"p. 7",translation:"AI",
  proceeds:{placement:"private",unit:"KRW",use:"Equipment",asOf:"2025-12-31",planned:"9999999999999999999",actual:"10000000000000000000"}};
assert.equal(parse([a],"2026-01-02").length,0);
assert.equal(parse([a],"2026-01-03")[0].label,"Original only");
const row=parse([a],"2026-01-04")[0];
assert.match(row.label,/AI translation/);
assert.equal(row.proceeds.at(-1),"-1");
assert.throws(()=>parse([a,a],a.known));
for(const change of [{translation:"official"},{known:"2026-02-29"},{proceeds:{...a.proceeds,actual:-2}},{tender:{event:"completed"}}])
  assert.throws(()=>parse([{...a,...change}],"2026-11-01"));
a.proceeds.actual=null;
assert.equal(parse([a],a.known)[0].proceeds.at(-1),"Unknown");
console.log("Knowledge cutoffs, language labels, exact differences, missing amounts, duplicates and invalid events passed");
