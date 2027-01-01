const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const read=vm.runInNewContext(fs.readFileSync("research/model_suite.js","utf8")+";dealDirectory");
const day="2026-07-01";
const party=id=>({id,name:id,role:"Advisor",source:"Synthetic"});
const deal=(id,ev,ids)=>({id,ev,parties:ids.map(party),version:"one",replaces:null,type:"Acquisition",
  issuer:"QA",name:"Synthetic",source:"Control",currency:"USD",status:"Completed",
  event:day,filed:day,known:day,target:"Fixture",financialDate:"2026-06-30",basis:"LTM",ebitda:10});
let checked=0;
for(let k=1;k<=30;k++){
  const ids=Array.from({length:k},(_,i)=>"A"+i);
  for(const [a,b] of [[10010,20020],[10,20],[100,7],[5000,20]]){
    const data=[deal("X",a*k/100,ids),deal("Y",b*k/100,ids),deal("Z",(a+b)/100,["B"])];
    for(const rows of [data,[...data].reverse()]){
      const scores=read(rows,day,"Acquisition").scores;
      assert.equal(scores.length,k+1);
      assert.ok(scores.every(g=>g.rank===1 && g.value===(a+b)/100));
      assert.doesNotThrow(()=>JSON.stringify(scores));checked++;
    }
  }
}
for(const type of ["IPO","Secondary"]){
  const rows=[deal("A",0,["A"]),deal("B",0,["B"])].map((r,i)=>({...r,type,price:i?.3:.1,primary:i?1:2,selling:i?0:1}));
  assert.ok(read(rows,day,type).scores.every(g=>g.rank===1 && g.value===.3));checked++;
}
const scores=read([deal("A",.3,["A"]),deal("B",.30000000000000004,["B"]),
  deal("C",null,["C"]),deal("D",0,["D"])],day,"Acquisition").scores;
assert.deepEqual(Array.from(scores,s=>s.rank),[1,2,3,null]);checked++;
console.log(JSON.stringify({checked,failed:0}));
