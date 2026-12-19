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

const history=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";merchandiseHistory");
const receipts=(period="2025",through="2026-01-03")=>history(index,"CAN",period,through);
assert.equal(receipts()[1].status,"No eligible exports");
assert.equal(receipts()[1].imports,5);
assert.equal(receipts()[1].total,null);
assert.equal(receipts("2025","2026-01-01").length,0);
year("2024",0,0);
assert.equal(receipts()[1].total,0);
assert.equal(receipts()[0].balance,1);
assert.equal(receipts("2024")[0].year,2024);
year("2021",3,5);
assert.equal(receipts()[3].status,"No eligible data");
assert.equal(receipts()[4].balance,-2);
year("2015",1,2);
assert.equal(receipts().length,5);
year("2016",3,7);
assert.equal(receipts().length,10);
index.get(JSON.stringify(["CAN","TM.VAL.MRCH.CD.WT","2025"])).updated="2026-01-03";
const mismatch=receipts()[0];
assert.equal(mismatch.status,"Different updates");
assert.equal(mismatch.total,null);
assert.equal(mismatch.balance,null);
assert.equal(mismatch.dates[0],"2026-01-02");
assert.equal(mismatch.dates[1],"2026-01-03");
assert.equal(receipts("2025","2026-01-02")[0].status,"No eligible imports");
console.log("Trade history source updates, zeros, gaps and ten-year limit passed.");
