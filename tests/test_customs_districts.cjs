const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const src=fs.readFileSync("research/global_economy.js","utf8");
const {customsDistricts,customsComparison}=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";({customsDistricts,customsComparison})");
const a={district:"01",month:"2025-01",product:"010101",partner:"CAN",known:"2025-03-02",citation:"Synthetic",value:100};
const b={...a,month:"2025-02",known:"2025-04-01",value:130};
const rows=[a,b,{...a,known:"2025-05-01",value:80},{...a,partner:"MEX",value:null},
  {...b,partner:"MEX"},{...b,district:"02"}];
const packet={source:"USITC DataWeb",unit:"USD",basis:"Customs",flow:"general imports",edition:"HS2022",rows};
const get=(data=rows,d="2025-05-01")=>customsDistricts({...packet,rows:data},d,new Set(["USA","CAN","MEX"]));
const compare=(list,filters={})=>customsComparison(list,a.month,b.month,filters);
const r=compare(get());
assert.equal(r.list.length,3);
assert.equal(r.complete,1);
assert.equal(r.before,80);
assert.equal(r.after,130);
assert.equal(r.list[0].percent,62.5);
assert.equal(compare(get(rows,"2025-04-30")).before,100);
assert.equal(compare(get(),{partner:"MEX"}).before,null);
assert.equal(compare(get(),{product:"010102"}).list.length,0);
assert.equal(compare(get(),{district:"02"}).complete,0);
assert.equal(compare(get([{...a,value:0},b])).list[0].percent,null);
assert.throws(()=>get([a,a]),/Duplicate/);
assert.throws(()=>customsComparison(get(),b.month,a.month,{}));
for(const patch of [{district:"0001"},{partner:"USA"},{product:"1234"},{value:-10},{value:1.1},{known:"2025-02-31"},{known:"2025-01-31"}])
  assert.throws(()=>get([{...a,...patch}]));
console.log("District pairing, HS6, revisions, incomplete coverage, filters, leading zeros and invalid rows passed.");
