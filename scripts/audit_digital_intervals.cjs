const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/desk.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function digitalActivity("))+";digitalActivity");
const day="2026-01-31";
const a={id:"A",asset:"Example",published:"2026-02-02",known:"2026-02-03",source:"Fixture",start:"2026-01-01",end:day};
const test=(digital,rows)=>run({permitted:true,universe:"Synthetic",method:"Test",digital,rows},"2026-02-03").values;
const venue={...a,venue:"A",market:"Spot",coverage:"Test",reportedUSD:100,adjustedUSD:75};
const peer={...venue,id:"B",venue:"B",adjustedUSD:25};
const pool={...a,chain:"C",pool:"P",base:"X",quote:"Y",baseReserve:1,quoteReserve:1,tvlUSD:null,ohlc:null};
const d={...a,total:1,maximum:2,circulating:0.5,unlock:"2026-05-01",units:1,terms:"Test",priceUSD:1.25};
let passed=0,failed=[];
function verify(name,fn){try{fn();passed++;}catch(e){failed.push([name,e.message]);}}
function rejects(name,mode,...rows){verify(name,()=>assert.throws(()=>test(mode,rows)));}
verify("HHI",()=>assert.equal(test("Venues",[venue,peer])[0][7],6250));
verify("common daily",()=>assert.equal(test("Venues",[{...venue,start:undefined},{...peer,start:day}])[0][7],6250));
verify("period mismatch",()=>assert(test("Venues",[venue,{...peer,start:day}]).every(x=>x[6]===null&&x[7]===null)));
for (const start of ["2026-02-01","2026-01-32",null]) rejects("invalid venue start","Venues",{...venue,start});
for (const priceDate of ["2026-01-30","2026-02-01",null]) rejects("price date","Dilution",{...d,priceDate});
verify("aligned FDV",()=>assert.equal(test("Dilution",[{...d,priceDate:day}])[0][6],2.5));
verify("missing maximum",()=>assert.equal(test("Dilution",[{...d,maximum:null}])[0][6],null));
rejects("over maximum","Dilution",{...d,units:3});
for (const change of [{},{maximum:4},{priceUSD:5},{total:1.1},{circulating:0.6},{units:2,unlock:"2027-01-01"}])
  rejects("contradiction or duplication","Dilution",d,{...d,id:"B",...change});
verify("distinct tranches",()=>assert.equal(test("Dilution",[d,{...d,id:"B",unlock:"2026-06-01"}]).length,2));
verify("later claim",()=>assert.equal(test("Dilution",[d,{...d,id:"B",maximum:3,known:"2026-02-04"}]).length,1));
const tranche={...d,circulating:0.1,total:0.2,maximum:0.3,units:0.1};
verify("exact fractional sum",()=>assert.equal(test("Dilution",[tranche,{...tranche,id:"B",unlock:"2026-06-01",units:0.2}]).length,2));
rejects("fraction above cap","Dilution",tranche,{...tranche,id:"B",unlock:"2026-06-01",units:0.20000000000000004});
for(const alt of [{start:day},{start:day,base:"Z"},{start:day,quote:"A"},{start:"2026-01-30"}])
  for(const reverse of [false,true]){
    const pair=[pool,{...pool,...alt,id:"B"}];
    rejects("overlap","Pools",...(reverse?pair.reverse():pair));
  }
const prev={...pool,id:"B",start:"2025-12-01",end:"2025-12-31"};
verify("adjacent",()=>assert.equal(test("Pools",[pool,prev]).length,2));
rejects("redefined","Pools",pool,{...prev,quote:"Z"});
verify("independent chain",()=>assert.equal(test("Pools",[pool,{...pool,id:"B",chain:"D"}]).length,2));
console.log(JSON.stringify({synthetic:true,passed,failed}));if(failed.length)process.exitCode=1;
