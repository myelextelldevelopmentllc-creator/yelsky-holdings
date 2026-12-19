const assert = require("node:assert/strict"), test = require("node:test");
const fs = require("node:fs"), vm = require("node:vm");
const source = fs.readFileSync("research/interface.js","utf8");
const {evidenceFields, evidenceTables:extract} = vm.runInNewContext(
  fs.readFileSync("research/fmp_research.js","utf8")+"\n"+
  source.slice(source.indexOf("function evidenceFields("))+";({evidenceFields,evidenceTables})");
const cik = "0000000002", acc = "0000000999-26-000012", filed = "2026-10-28";
const end = "2026-09-30", start = "2026-07-01";
const index = "https://www.sec.gov/Archives/edgar/data/2/000000099926000012/0000000999-26-000012-index.htm";
const q = {key:"revenue",basis:"three_months",tag:"Revenues",unit:"USD",start,end,value:0,filed,accession:acc};
const ytd = {...q,basis:"year_to_date",start:"2026-01-01",value:99};
const assets = {...q,basis:"point_in_time",key:"assets",tag:"Assets",start:null,value:100};
const basic = {...q,key:"basic_weighted_average_shares",tag:"WeightedAverageNumberOfSharesOutstandingBasic",
  value:101,unit:"shares"};
const proof = {tag:"Revenues",filed:"2026-03-11",accession:"0000000002-26-000001"};
const row = {ticker:"SYN",cik,period_end:"2025-12-31",metrics:{revenue:156,net_income:-15},
  evidence:{revenue:proof,net_income:{...proof,tag:"NetIncomeLoss"}},
  quarterly_filing:{status:"available",period_end:end,form:"10-Q/A",source_url:index+"l",filed,accession:acc,
    facts:[q,ytd,assets,basic]}};
const snapshot = {sec_issuers:1,snapshot_id:"a".repeat(64),as_of:"2026-12-19",rows:[row]};
const read = (change={},keys=["revenue"],basis="three_months",before=snapshot.as_of) =>
  extract({...snapshot,rows:[{...row,...change}]},"syn",before,basis,keys);

test("preserve field-specific annual and 10-Q/A receipts, zero, negative values, YTD and EPS units",()=>{
  const all = read({},["revenue","net_income","assets","basic_weighted_average_shares"],"all");
  assert.equal(all.length,10);
  const lookup = (key,basis)=>all.find(r=>r.key===key && r.basis===basis);
  assert.equal(lookup("net_income","annual").value,-15);
  assert.equal(lookup("revenue","annual").accession,proof.accession);
  assert.equal(lookup("revenue","three_months").value,0);
  assert.equal(lookup("revenue","three_months").url,index);
  assert.equal(lookup("revenue","three_months").form,"10-Q/A");
  assert.equal(lookup("revenue","year_to_date").value,99);
  assert.equal(lookup("assets","point_in_time").value,100);
  assert.equal(lookup(basic.key,"three_months").unit,"shares");
  assert.equal(lookup(basic.key,"year_to_date").value,undefined);
  assert.equal(lookup("assets","year_end").status,"No eligible receipt");
});

test("one cell per issuer, field and basis including conflicting listings",()=>{
  const other = {...row,ticker:"SYN.B"};
  const run = (second,symbols) => extract({...snapshot,rows:[row,second]},symbols,snapshot.as_of,"annual",["revenue"]);
  assert.equal(run(other,"syn SYN.B 2").length,1);
  assert.equal(run({...other,metrics:{revenue:0}},"syn")[0].status,"Listing conflict");
  assert.equal(run({...other,metrics:{}},"syn")[0].value,undefined);
  assert.throws(()=>run({...row,cik:"0000000003"},"syn"),/Multiple issuers/);
  assert.throws(()=>run(other,"syn impossible"),/No published match/);
});

test("strict filing cutoff, no stale metadata or unsupported fields",()=>{
  const [missing] = read({},["revenue"],"three_months",filed);
  for(const key of ["value","start","end","tag","accession","filed","url"]) assert.equal(missing[key],undefined);
  assert.equal(read({},["revenue"],"three_months","2026-10-29")[0].value,0);
  assert.equal(read({},["revenue"],"annual",proof.filed)[0].value,undefined);
  assert.throws(()=>read({},["revenue"],"all","2026-12-20"),/cutoff/);
  assert.throws(()=>read({},["revenue"],"all","2026-02-29"),/cutoff/);
  for (const missing of [[],["free_cash_flow"],["shares_outstanding"],["revenue","revenue"],["private_note"]])
    assert.throws(()=>read({},missing),/fields/);
  assert.throws(()=>extract({...snapshot,sec_issuers:0},"syn",snapshot.as_of,"annual",["revenue"]),/snapshot/);
  assert.equal(evidenceFields().length,16);
});

test("reject mismatched filing, tag, taxonomy, unit, duration or duplicated quarter",()=>{
  for(const change of [{value:true},{value:Infinity},{value:Number.MAX_SAFE_INTEGER+1},{tag:"Assets"},
    {accession:proof.accession},{unit:"shares"},{taxonomy:"dei"},{start:"2026-04-01"},{start:"2026-02-29"},
    {end:"2026-09-29"},{filed:"2026-10-20"},{cik:"0000000099"}])
    assert.equal(read({quarterly_filing:{...row.quarterly_filing,facts:[{...q,...change}]}})[0].value,undefined);
  for(const change of [{facts:[q,q]},{facts:[ytd]},{form:"10-K"},{cik:"0000000099"},
    {source_url:"https://example.invalid/"},{status:"unavailable"}])
    assert.equal(read({quarterly_filing:{...row.quarterly_filing,...change}})[0].value,undefined);
  for(const change of [{unit:"EUR"},{form:"10-Q"},{end:"2025-12-30"},{source_url:"https://example.invalid/"},{tag:"RevenueFake"},{filed:"2025-11-01"},{accession:"invalid"}])
    assert.equal(read({evidence:{revenue:{...proof,...change}}},["revenue"],"annual")[0].value,undefined);
});
