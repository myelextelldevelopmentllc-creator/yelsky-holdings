// Local review against the retained 31 December SEC index-data directory.
const fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const assert=require("node:assert/strict"), crypto=require("node:crypto");
const {issuerDisclosures:table,interestReceipts:refs}=vm.runInNewContext(
  fs.readFileSync("research/investments.js","utf8")+";({issuerDisclosures,interestReceipts})");
const cik="0000789019", other="0000320193", cutoff="2026-12-30";
const base={id:"X",entity:"Control",sequence:1,version:"a",replaces:null,
  source:"Synthetic control",filed:"2025-02-01",known:"2025-02-03",currency:"USD"};
const fee={...base,start:"2024-01-01",end:"2024-12-31",engagement:"Audit",auditor:"Firm",
  audit:50,related:25,tax:20,other:5};
const grant={...base,kind:"Grant",agency:"G",program:"A",recipientId:"B",recipient:"Person",
  awarded:"2025-01-01",amount:50,status:"Active"};
let count=0;const failed=[];
function test(label,fn){++count;try{fn();}catch(e){failed.push(label+" "+e.message.slice(0,90));}}
for(const [analysis,item,patches] of [
  ["Audit fees",fee,{auditor:"Other",start:"2024-01-02",end:"2024-12-30",engagement:"Review"}],
  ["Funding",grant,{kind:"Contract",agency:"H",recipientId:"C",program:"P",awarded:"2025-01-02"}]
]){
  const run=(patch,day=cutoff,history=false)=>table({analysis,entity:"Control",cik,linkSource:"Fixture",
    linkKnown:"2025-01-01",rows:[{...item,version:"b",sequence:2,replaces:"a",known:"2025-03-03",
      ...(analysis==="Funding"?{amount:60}:{tax:30}),...patch},item]},cik,day,history);
  for(const [key,v] of Object.entries({...patches,known:"2025-02-02",currency:"EUR",cik:other})){
    for(const history of [false,true]) test(analysis+key+history,
      ()=>assert.throws(()=>run({[key]:v},cutoff,history)));
  }
  test(analysis+" replace",()=>assert.equal(run({}).rows.length,1));
  test(analysis+" history",()=>assert.equal(run({},cutoff,true).rows.length,2));
  test(analysis+" future",()=>assert.equal(run({currency:"EUR"},"2025-02-04").rows.length,1));
}
const day="2026-10-28", accession="0001193125-26-436133";
for(const field of ["event_evidence","evidence","reported_shares","quarterly_filing"]){
  const read=(id,props={},row=cik)=>{
    const r={accession,shares_filed:day,filing_date:day,filed:day,cik:id,...props};
    const value=field==="event_evidence"?[r]:field==="evidence"?{revenue:r}:r;
    return refs([{cik:row,[field]:value}],[cik],cutoff);
  };
  for(const id of [cik,789019,"789019",undefined])test(field+" owned",()=>assert.equal(read(id).length,1));
  for(const id of [null,other,[cik],{},true,"",0,"00000789019"]){
    test(field+" disputed",()=>assert.equal(read(id).length,0));
    test(field+" row",()=>assert.equal(read(cik,{},id).length,0));
  }
  for(const p of [{filed:"2026-10-29"},{filed:[day]},{accession:[accession]}])
    test(field+" malformed",()=>assert.equal(read(cik,p).length,0));
}
const root=process.argv[2];
const rows=fs.readdirSync(root).filter(f=>/^chunk-\d+\.json$/.test(f)).sort()
  .flatMap(f=>JSON.parse(fs.readFileSync(path.join(root,f))).rows);
const keys=Array.from(new Set(rows.map(r=>r.cik))).sort();
const receipts=refs(rows,keys,cutoff);
assert.equal(rows.length,5807);
assert.equal(receipts.length,21439);
const digest=crypto.createHash("sha256").update(JSON.stringify(receipts)).digest("hex");
assert.equal(digest,"07158497807ccca6aa4a125119f6ac46ff703db1aca11f53c21619ee1c56cb79");
console.log(JSON.stringify({count,failed:failed.length,samples:failed.slice(0,3),retained:receipts.length,digest}));
if(failed.length) process.exitCode=1;
