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
{
  const {review,ads:readAds}=vm.runInNewContext(code.slice(code.indexOf("function secIdentifierReview("),
    code.indexOf("function addexDisclosure("))+";({review:secIdentifierReview,ads:adxnEvidence})");
  const ads=through=>readAds(through,"2026-12-20");
  assert.equal(readAds("2023-10-23","2023-10-23").length,0);
  assert.equal(readAds("2026-05-15","2026-05-15").length,1);
  assert.equal(readAds("2026-05-15","2026-05-16").length,2);
  assert.equal(readAds("2026-05-15","2026-02-29").length,0);
  const listings=[
    {cik:"0000000123",ticker:"ABC",exchange:"A",name:"First"},
    {cik:"0000000123",ticker:"ABC.B",exchange:"A",name:"First Class B"},
    {cik:"0000000321",ticker:"ABC",exchange:"Other Venue"},
    {cik:"../bad",ticker:"ABC",exchange:"A"},
    {cik:"0000000000",ticker:"ABC",exchange:"A"},
    null
  ];
  const result=review(listings," Ticker: abc ");
  assert.equal(result.issuers,2);
  assert.equal(result.invalid,2);
  assert.equal(result.matches.length,2);
  assert.equal(result.matches[0].issuer,"https://www.sec.gov/edgar/browse/?CIK=0000000123");
  assert.equal(result.matches[1].name,"—");
  assert.equal(review(listings,"ABC@other").matches.length,0);
  assert.equal(review(listings,"abc @ OTHER venue").matches[0].cik,"0000000321");
  assert.equal(review(listings,"CIK 123").matches.length,2);
  assert.equal(review(listings,"CIK:123").issuers,1);
  assert.equal(review(listings,"123@A").matches.length,2);
  assert.equal(review(listings,"0000000123").matches.length,2);
  assert.equal(review(listings,"abc.b").matches.length,1);
  assert.equal(review([listings[0],listings[0]],"ABC").matches.length,2);
  for(const term of ["ABC@", "abc@a@b","MSFT/AAPL","000","CIK:","CIK 00000000000","@a",null,42])
    assert.equal(review(listings,term),null);

  for(const cutoff of ["2023-10-22",null,"2026-02-29","2026-02-30","2027","2026-12-20T00:00:00Z"])
    assert.equal(ads(cutoff).length,0);
  const event=ads("2023-10-23");
  assert.equal(event.length,1);
  assert.equal(event[0].effective,"2023-10-23");
  assert.equal(event[0].previous,6);
  assert.equal(event[0].ordinary,120);
  assert.equal(event[0].ordinary/event[0].previous,event[0].oldADS);
  assert.equal(event[0].index,"https://www.sec.gov/Archives/edgar/data/1574232/000110465923110607/0001104659-23-110607-index.htm");
  assert.equal(ads("2026-05-14").length,1);
  assert.equal(ads("2026-05-15")[1].document,"https://www.sec.gov/Archives/edgar/data/1574232/000110465926062447/adxn-20251231x20f.htm");
}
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
