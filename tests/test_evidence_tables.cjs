const assert = require("node:assert/strict"), test = require("node:test");
const fs = require("node:fs"), vm = require("node:vm");
const source = fs.readFileSync("research/interface.js","utf8");
const filingGuard=fs.readFileSync("research/terminal.js","utf8").match(/^function filingDateConflicts\([\s\S]*?^\}/m);
assert.ok(filingGuard,"the SEC table requires the terminal filing-date check");
const {evidenceFields, evidenceTables:extract} = vm.runInNewContext(
  filingGuard[0]+"\n"+fs.readFileSync("research/fmp_research.js","utf8")+"\n"+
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

test("annual flows bind a retained or direct start, balance sheets remain instant",()=>{
  const annual = (fact,extra={})=>read({evidence:{revenue:fact},...extra},["revenue"],"annual")[0];
  const starts = {period_starts:{revenue:"2025-01-01"}};
  assert.equal(annual(proof).start,null); // older snapshot without starts
  assert.equal(annual(proof,starts).start,"2025-01-01");
  assert.equal(annual({...proof,start:"2025-01-01",form:"10-K/A"}).form,"10-K/A");
  assert.equal(annual({...proof,start:"2025-01-01"}).start,"2025-01-01");
  for (const start of ["2024-12-17","2025-01-16"])
    assert.equal(annual({...proof,start}).value,156);
  for (const start of ["2024-12-16","2025-01-17","2025-02-29","2025-10-01","",null,[]])
    assert.equal(annual({...proof,start}).value,undefined);
  for (const period_starts of [[],null,"bad",{},{revenue:"2025-10-01"},{revenue:"2025-02-29"}])
    assert.equal(annual(proof,{period_starts}).value,undefined);
  assert.equal(annual({...proof,start:"2025-01-02"},starts).value,undefined);
  const balance={metrics:{assets:150},evidence:{assets:{...proof,tag:"Assets"}}};
  assert.equal(read(balance,["assets"],"annual")[0].value,150);
  assert.equal(read({...balance,period_starts:{assets:"2025-01-01"}},["assets"],"annual")[0].value,undefined);
  balance.evidence.assets.start="2025-01-01";
  assert.equal(read(balance,["assets"],"annual")[0].value,undefined);
});

test("quarter and year-to-date durations are inclusive and cannot be interchanged",()=>{
  const length = (basis,days)=>{
    const start = new Date(Date.parse(end)-(days-1)*86400000).toISOString().slice(0,10);
    return read({quarterly_filing:{...row.quarterly_filing,facts:[{...q,basis,start}]}},["revenue"],basis)[0];
  };
  for (const [basis,valid,invalid] of [
    ["three_months",[75,91,105],[66,74,106,165,273]],
    ["year_to_date",[165,182,205,255,273,285],[105,107,164,206,254,286,310]]]) {
    for (const days of valid) assert.equal(length(basis,days).value,0,basis+" "+days);
    for (const days of invalid) {
      const result=length(basis,days);
      for (const field of ["value","start","end","accession","filed","url"])
        assert.equal(result[field],undefined,basis+" "+days+" "+field);
    }
  }
});

test("issuer numbers agree across receipts, fields, forms and listings",()=>{
  const quarter=(fact,filing={})=>read({quarterly_filing:{...row.quarterly_filing,...filing,facts:[fact]}})[0];
  assert.equal(quarter({...q,cik:2},{cik:"2"}).value,0);
  assert.equal(read({evidence:{revenue:{...proof,cik:2}}},["revenue"],"annual")[0].value,156);
  for (const patch of [{cik:3},{cik:true},{cik:null},{ticker:"WRONG"},{symbol:"WRONG"},{exchange:"N"},
      {taxonomy:"ifrs-full"},{currency:"EUR"},{end:"2026-09-29"}]) {
    assert.equal(quarter(q,patch).value,undefined);
    assert.equal(quarter({...q,...patch}).value,undefined);
    assert.equal(read({evidence:{revenue:{...proof,...patch}}},["revenue"],"annual")[0].value,undefined);
  }
  for (const patch of [{form:"10-K"},{form:"10-Q"},{source_url:index.replace("/2/","/3/")}])
    assert.equal(quarter({...q,...patch}).value,undefined);
  for (const patch of [{key:"assets"},{value:155},{basis:"three_months"},{accession:"0000000000-26-000000"}])
    assert.equal(read({evidence:{revenue:{...proof,...patch}}},["revenue"],"annual")[0].value,undefined);
  const conflict={excluded_facts:[{key:q.key,basis:q.basis,reason:"conflicting_observations"}]};
  assert.equal(quarter(q,conflict).value,undefined);
  const first={...row,period_starts:{revenue:"2025-01-01"}};
  const second={...row,ticker:"SYN.B",period_starts:{revenue:"2025-01-02"}};
  const results=extract({...snapshot,rows:[first,second]},"SYN 2 SYN.B",snapshot.as_of,"annual",["revenue"]);
  assert.equal(results.length,1);
  assert.equal(results[0].status,"Listing conflict");
  assert.equal(results[0].url,undefined);
});

test("bounded exact selection rejects forged or duplicate controls",()=>{
  for (const malformed of [null,[],42,"",Array(21).fill("SYN").join(" "),"0","0000000000"])
    assert.throws(()=>extract(snapshot,malformed,snapshot.as_of,"all",["revenue"]));
  for(const sec_issuers of [-1,true,"1",1.5]) assert.throws(()=>readSnapshot({...snapshot,sec_issuers}));
  function readSnapshot(s){return extract(s,"SYN",s.as_of,"annual",["revenue"]);}
  for(const ticker of ["=SYN","SYN\nBAD","SYN,ERR",""]){
    assert.throws(()=>extract({...snapshot,rows:[{...row,ticker}]},"2",snapshot.as_of,"all",["revenue"]));
  }
  const numeric = readSnapshot({...snapshot,rows:[{...row,cik:2}]});
  assert.equal(numeric[0].cik,cik);
  assert.equal(numeric[0].value,156);
});

test("unselected sources cannot move an accession across the publication cutoff",()=>{
  const sales={...proof,accession:"0001193125-26-323660",filed:"2026-07-29"};
  const early={...sales,filed:"2026-07-01"};
  const company={...row,period_end:"2026-06-30",metrics:{revenue:331839000000},
    evidence:{revenue:early,operating_income:{...sales,tag:"OperatingIncomeLoss"}}};
  const amounts=(issuer,cutoff="2026-07-02",others=[])=>extract({...snapshot,rows:[issuer,...others]},
    "SYN",cutoff,"annual",["revenue"])[0];
  for(const cutoff of ["2026-07-02","2026-08-02"]) {
    const withheld=amounts(company,cutoff);
    assert.equal(withheld.status,"No eligible receipt");
    for(const k of ["start","end","tag","filed","accession","url","value"])
      assert.equal(withheld[k],undefined,k);
  }
  const sound={...company,evidence:{...company.evidence,revenue:sales}};
  assert.equal(amounts(sound).value,undefined);
  assert.equal(amounts(sound,"2026-07-29").value,undefined);
  assert.equal(amounts(sound,"2026-07-30").value,331839000000);
  const amendment={...company,evidence:{...company.evidence,revenue:{...early,accession:"0001193125-26-300001"}}};
  assert.equal(amounts(amendment).value,331839000000);
  // The accession belongs to an agent. Two issuers can report it on one day.
  const coFiler={...sound,ticker:"SECOND",cik:55};
  assert.equal(amounts(sound,"2026-08-02",[coFiler]).value,331839000000);
  assert.equal(amounts(sound,"2026-08-02",[{...coFiler,evidence:{cash:early}}]).value,undefined);
  const accession=sales.accession;
  for (const field of ["filing_date","filingDate","filed_date","filedDate","shares_filed","sharesFiled"]) {
    const revenue={...early,[field]:sales.filed};
    assert.equal(amounts({...company,evidence:{revenue}}).value,undefined,field);
  }
  for(const other of [
    {event_evidence:[{accession,filing_date:sales.filed}]},
    {reported_shares:{accession,shares_filed:sales.filed}},
    {market_cap_provenance:{accession,shares_filed:sales.filed}},
    {history:[{period_end:"2025-06-30",evidence:{cash:sales}}]},
    {trailing:{evidence:{prior:[sales]}}},
    {quarterly_filing:{...row.quarterly_filing,facts:[sales]}},
    {quarterly_filing:{...row.quarterly_filing,comparative_facts:[sales]}},
    {quarterly_filing:{...row.quarterly_filing,other_observations:[sales]}},
    {quarterly_filing:{...row.quarterly_filing,accession,filed:sales.filed}},
  ]) assert.equal(amounts({...company,evidence:{revenue:early},...other}).value,undefined);
});

test("quarterly duplicate checks keep distinct comparative periods and independent cells",()=>{
  const run=change=>read({quarterly_filing:{...row.quarterly_filing,...change}});
  const prior={...q,start:"2025-07-01",end:"2025-09-30",value:8};
  assert.equal(run({comparative_facts:[prior]})[0].value,0);
  assert.equal(run({other_observations:[ytd]})[0].value,0);
  assert.equal(run({other_observations:[{...q,value:33}]})[0].value,undefined);
  assert.equal(run({other_observations:[q]})[0].value,undefined);
  assert.equal(run({comparative_facts:[{...q,value:33}]})[0].value,undefined);
  assert.equal(run({excluded_facts:[{key:"revenue",basis:q.basis,reason:"conflicting_revenue_concepts"}]})[0].value,undefined);
  assert.equal(run({excluded_facts:[{key:"assets",basis:"point_in_time",reason:"after_report_date"}]})[0].value,0);
  for(const key of ["facts","other_observations","comparative_facts"]) {
    const other={...assets,filed:"2026-10-29"};
    assert.equal(run({[key]:key==="facts"?[q,other]:[other]})[0].value,undefined);
  }
});
