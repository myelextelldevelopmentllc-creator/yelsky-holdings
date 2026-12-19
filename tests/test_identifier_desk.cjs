const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const {createHash,webcrypto}=require("node:crypto");
const code=fs.readFileSync("research/interface.js","utf8");
const read=vm.runInNewContext(code.slice(code.indexOf("async function identifierSnapshot("))+";identifierSnapshot",{crypto:webcrypto,TextEncoder});
const sha=(...parts)=>createHash("sha256").update(parts.join("\0")).digest("hex");
const packet={format:"yelsky-openfigi-candidates-v1",source:"OpenFIGI v3 mapping",source_url:"https://www.openfigi.com/api/documentation",
  terms_url:"https://www.openfigi.com/docs/terms-of-service",retrieved_at:"2026-12-01T00:00:00Z",response_sha256:sha("result"),request_sha256:sha("request")};
packet.snapshot_id=sha(packet.response_sha256,packet.request_sha256,packet.retrieved_at);
const figi="BBG000000001";
const candidate=(j,i,composite)=>({figi,composite_figi:composite,share_class_figi:null,
  candidate_id:sha(packet.snapshot_id,j,i,figi),result_index:i});
const base={id_type:"TICKER",scope_type:"exchCode",scope:"US",id_value:"ABC",outcome:"matched"};
packet.jobs=[
 {...base,job_index:0,candidates:[candidate(0,0,figi),candidate(0,1,null)]},
 {...base,job_index:1,scope_type:"micCode",scope:"XNAS",candidates:[candidate(1,0,"BBG000000002")]},
 {...base,job_index:2,id_type:"ID_ISIN",scope:"",scope_type:"",id_value:"US0000000001",outcome:"warning",message:"No identifier found.",candidates:[]},
 {...base,job_index:3,outcome:"warning",message:"Other warning",candidates:[]},
 {...base,job_index:4,outcome:"error",message:"Internal detail",candidates:[]}
];
packet.job_count=5;
packet.candidate_count=3;
(async()=>{
 const result=await read(packet);
 assert.deepEqual(Array.from(result.jobs,j=>j.outcome),["Ambiguous","One candidate","No match","Provider warning","Provider error"]);
 assert.ok(result.conflicts.has(figi));
 assert.equal(result.missingParents,3);
 assert.equal(result.jobs[0].candidates[0].composite,figi);
 assert.ok(!JSON.stringify(result).includes("Internal detail"));
 for(const change of [
   p=>p.source_url="https://example.org",p=>p.job_count++,p=>p.request_sha256=sha("other"),
   p=>p.jobs[0].job_index=4,p=>p.jobs[0].scope="",p=>p.jobs[0].id_type="ID_CUSIP",
   p=>p.jobs[0].candidates[0].figi="BBG000000007",p=>p.jobs[0].candidates[1].result_index=2,
   p=>p.jobs[0].candidates[1].share_class_figi="bogus",p=>p.jobs[2].outcome="matched",
   p=>p.jobs[0].candidates=Array(201).fill(p.jobs[0].candidates[0]),p=>p.candidate_count++,
 ]) {
   const copy=structuredClone(packet); change(copy);
   await assert.rejects(read(copy),/Invalid OpenFIGI/);
 }
 console.log("OpenFIGI typed v1 jobs, order, role collisions, nulls, outcomes, caps and receipt consistency passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
