const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const {wdiUpdates,wdiMembership}=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";({wdiUpdates,wdiMembership})");
const id="TX.VAL.MRCH.CD.WT", day="2026-01-01";
const row=(code,value,updated=day)=>({code,id,period:"2025",updated,value});
const a=[row("CAN",0),row("USA",1),row("FRA",null),row("GBR",1),row("ITA",5),row("IND",null)];
const b=[row("CAN",1),row("USA",1),row("FRA",0),row("GBR",null),row("BEL",2),row("IND",null)];
const compare=(keep=()=>true)=>wdiUpdates(a,b,id,"2025",keep);
assert.equal(compare().compared,2);
assert.deepEqual(Array.from(compare().changes,r=>r.kind),["Row added","Same-date difference","Newly reported","Now unreported","Row absent"]);
assert.equal(compare(r=>r.code==="ITA").changes[0].a.value,5);
assert.equal(compare(r=>r.code==="CAN").changes[0].a.value,0);
for(const r of b) r.updated="2026-01-02";
assert.equal(compare().changes[1].kind,"Value changed");
assert.equal(compare().from,day);
assert.equal(compare().to,"2026-01-02");
for(const other of [{...b[0],id:"TM.VAL.MRCH.CD.WT"},{...b[0],period:"2024"}]){
  assert.equal(wdiUpdates(a,[other],id,"2025",()=>true).compared,0);
}
const filters=[{dir:"min",value:0},{dir:"max",value:2}];
for(const [x,y,want] of [[0,2,"Match"],[0,3,"Outside"],[-1,2,"Outside"],[null,3,"Missing"],[0,null,"Missing"]]){
  assert.equal(wdiMembership([{value:x},{value:y}],filters),want);
}
assert.equal(wdiMembership([undefined,{value:2}],filters),"Missing");
console.log("WDI edition differences, missing rows, zero and joint thresholds passed");
