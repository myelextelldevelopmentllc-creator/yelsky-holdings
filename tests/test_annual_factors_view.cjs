const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const src=fs.readFileSync("research/valuation.js","utf8");
const read=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";annualFactorView");
const row=(year,rev)=>({period:year+"-06-30",prior:(year-1)+"-06-30",
 lines:Object.entries({revenue:rev,operating_income:0,operating_cash:25,capex:5,net_income:20,assets:0,liabilities:3})
   .map(([key,value])=>({key,tag:key,url:"fixture",filed:year+"-08-01",value}))});
const a=row(2025,100),b=row(2024,80);
const readA=()=>read([a,b],a.period,"2025-08-02")[0];
assert.equal(readA().growth,25);
assert.equal(readA().margin,0);
assert.equal(readA().conversion,125);
assert.equal(readA().fcf,20);
assert.equal(readA().leverage,null);
assert.equal(read([a,b],b.period,"2025-08-02").length,1);
assert.equal(read([a,b],a.period,"2025-08-01")[0].margin,null);
assert.equal(read([a,b],a.period,"2025-08-01")[0].growth,null);
b.lines[0].tag="changed";assert.equal(readA().growth,null);
a.lines[2].filed="2025-08-02";assert.equal(readA().fcf,null);
assert.equal(readA().conversion,null);
assert.equal(read([a,row(2023,5)],a.period,"2026-01-01")[0].growth,null);
console.log("Annual factors, cutoff, nonpositive bases, zero, tag changes and year gaps passed");
