const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const compare=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";merchandiseComparison");
const index=new Map(),x="TX.VAL.MRCH.CD.WT",m="TM.VAL.MRCH.CD.WT";
function add(id,period,value,updated="2026-01-01"){
  const row={code:"CAN",period,id,updated,value};
  index.set(JSON.stringify(["CAN",id,period]),row);
}
const get=()=>compare(index,"CAN","2025","2026-01-02");
add(x,"2025",0);add(m,"2025",10);
assert.equal(get().balance,-10);
assert.equal(get().change,null);
add(x,"2023",50);add(m,"2023",25);
assert.equal(get().change,null);
add(x,"2024",30);add(m,"2024",10);
assert.equal(get().change,-30);
add(m,"2024",10,"2026-01-02");
assert.equal(get().change,null);
add(m,"2025",0,"2026-01-02");
assert.equal(get().balance,null);
assert.equal(get().imports,0);
add(m,"2025",0);
assert.equal(get().balance,0);
for(const value of [null,undefined,NaN,Infinity,-1,"5"]){
  add(x,"2025",value);assert.equal(get().balance,null);
}
for(const updated of ["2025-12-31","2025-02-30","2026-01-03"]){
  add(x,"2025",20,updated);assert.equal(get().exports,null);
}
assert.equal(compare(index,"USA","2025","2026-01-02").balance,null);
console.log("World merchandise totals, adjacent years, edition isolation, invalid values, signs and cutoffs passed.");
