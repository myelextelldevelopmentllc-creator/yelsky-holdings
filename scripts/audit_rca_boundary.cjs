// Synthetic proportional cohorts and one-unit deviations. No data acquisition.
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const src=fs.readFileSync("research/global_economy.js","utf8");
const read=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";globalRelease");
function calc(values) {
  const reporters=["CAN","MEX"],products=["A","B"];
  const rows=values.map((exports,i)=>({reporter:reporters[i>>1],product:products[i%2],exports,
    year:"2024",published:"2025-02-01",known:"2025-02-02",citation:"Synthetic",edition:"Control"}));
  return read({mode:"Export complexity",reporters,products,period:"2024",source:"Control",
    basis:"Synthetic",unit:"USD",edition:"Control",rows},"2025-03-01",new Set(reporters)).rows;
}
let tested=0,errors=0;
for(let a=1;a<=20;a++)for(let b=1;b<=20;b++){
  for(const delta of [-1,0,1]){
    const out=calc([a/10,b/10,3*a/10,(30*b+delta)/100]);
    if(!out.every(row=>row.slice(4,7).every(n=>n===(delta?1:2))) ||
      !out.every((row,i)=>delta===0?row[3]===1:(row[3]>1)===((i===0||i===3)===(delta>0))))errors++;
    tested++;
  }
}
for(const scale of ["1e-150","1e-20","1e-9","1e12"]){
  assert.ok(calc([1,4,3,12].map(n=>Number(n+"e"+scale.split("e")[1]))).every(row=>row[3]===1 && row[6]===2));
}
assert.ok(calc([1,null,4,12]).every(r=>r.slice(3,7).every(n=>n===null)));
assert.equal(calc([0,0,3,12])[0][3],null);
console.log(JSON.stringify({tested,errors}));
assert.equal(errors,0);
