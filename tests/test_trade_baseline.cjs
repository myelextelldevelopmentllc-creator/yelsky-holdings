const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const calculate=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";tradeBaseline");
const index=new Map();
function year(period,x,m,updated="2026-01-02"){
  for(const [id,value] of [["TX.VAL.MRCH.CD.WT",x],["TM.VAL.MRCH.CD.WT",m]]){
    const row={period,code:"CAN",id,value,updated};
    index.set(JSON.stringify(["CAN",id,period]),row);
  }
}
const study=(period="2025",through="2026-01-03")=>calculate(index,"CAN",period,through);
year("2025",3,2);year("2024",0,0);year("2023",15,0);
assert.equal(study().mae,10);
assert.equal(study().bias,-5);
assert.equal(study().rows[0].baseline,0);
assert.equal(study("2024").rows.length,1);
assert.equal(study("2024").rows[0].year,2024);
assert.equal(study("2025","2026-01-01").mae,null);
year("2024",1,null);
assert.equal(study().rows.length,0);
year("2024",1,3,"2026-01-01");
assert.equal(study().rows.length,0);
year("2024",-1,5);
assert.equal(study().rows.length,0);
console.log("Annual baseline with gaps, edition changes, zero, cutoff and signed errors passed");
