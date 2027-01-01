// Synthetic calibration, holdout and matched series only.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const hedge=vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";hedgeCandidates");
const errors=[];
let passed=0;
function near(x,y){assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-12);}
for(const precision of [0,6,8,10,14,30,120,190,270]){
  for(const shift of [false,true]){
    try{
      const token=precision?"0."+"0".repeat(precision-1)+"1":"1";
      const data=Array.from({length:30},(_,i)=>({day:String(i),r:(i%2?1:-1)*Number(token)/100}));
      const source="date,INV,FLAT,GAP\n"+data.map(({day},i)=>{
        const negative=Boolean(i%2)!==(shift&&i>=20);
        const x=(negative?"-":"")+token;
        return [day,x,token,i===29?"":x].join(",");
      }).join("\n");
      const result=hedge(data,source,20);
      const inverse=result.ranked.find(p=>p.name==="INV");
      near(inverse.weight,1);near(inverse.before,1);near(inverse.after,shift?-3:1);
      assert.equal(inverse.capped,false);
      assert.equal(result.excluded[0][1],"Constant calibration");
      assert.equal(result.ranked.find(p=>p.name==="GAP").after,null);
      assert.throws(()=>hedge(data.map(p=>({...p,r:.1})),source,20),/variation/);
      passed++;
    }catch(error){errors.push([precision,shift,error.message]);}
  }
}
console.log(JSON.stringify({passed,failed:errors.length,errors},null,2));
if(errors.length)process.exitCode=1;
