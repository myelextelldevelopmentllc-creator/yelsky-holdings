"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const read=f=>fs.readFileSync("research/"+f+".js","utf8");
const code=read("identity_review")+";({directoryDisclosureIndex,selectedDirectoryDisclosures})";
const {directoryDisclosureIndex:eligible,selectedDirectoryDisclosures:select}=
  vm.runInNewContext(read("model_suite")+"\n"+code);
const m=asOf=>({source:"SEC EDGAR",policy:"sec_issuers_v1",later:{asOf}});
const nameChange={ticker:"BOLD",venue:"NASDAQ",earlier:{cik:"0001782303"},later:{cik:"0001782303"}};
const removal={ticker:"RPID",venue:"NASDAQ",earlier:{cik:"0001380106"}};
const before=(date,selection)=>select(eligible(m(date)),selection);
test("an issuer disclosure can explain a divergence but cannot overwrite a directory ticker",()=>{
  const d=structuredClone(nameChange);
  const records=before("2026-12-25",[d]);
  const split=records.find(x=>x.status==="Reverse split effective");
  assert.equal(split.event_date,"2026-12-18");
  assert.equal(split.published,"2026-12-22");
  assert.equal(split.symbol,"AATD");
  assert.equal(split.cik,d.later.cik);
  assert.equal(split.directory_observations.length,2);
  assert.ok(split.directory_observations.every(x=>x.ticker==="BOLD"));
  assert.deepEqual(d,nameChange);
  assert.equal(before("2026-12-21",[d]).some(x=>x.symbol==="AATD"),false);
  assert.equal(before("2026-12-22",[d]).some(x=>x.status==="Trading confirmed"),false);
  assert.equal(before("2026-12-23",[d]).some(x=>x.status==="Trading confirmed"),true);
});
test("keep the filer and issuer distinct and do not invent a removal date",()=>{
  const x=before("2026-12-25",[removal]).find(x=>x.form==="25-NSE");
  assert.equal(x.filer_cik,"0001354457");
  assert.equal(x.cik,"0001380106");
  assert.equal(x.source,"https://www.sec.gov/Archives/edgar/data/1354457/000135445726001155/primary_doc.xml");
  assert.equal(x.date_source,"https://www.sec.gov/Archives/edgar/data/1380106/");
  for(const patch of [{filer_cik:x.cik},{form:"8-K"},{accepted:x.published},{filed:x.published},
    {source:x.source.replace("/1354457/","/1380106/")},{date_source:x.index},{cik:"0000320193"},
    {published:"2026-12-10"},{index:x.index.replace("/1354457/","/1380106/")}]){
    const reader=vm.runInNewContext(code,{disclosedLifecycle:()=>[{...x,...patch}]});
    assert.equal(reader.directoryDisclosureIndex(m("2026-12-25")).length,0);
  }
  assert.equal(x.published,"2026-12-09");
  assert.equal(x.filed,null);
  assert.equal(x.accepted,null);
  assert.equal(x.directory_observations[0].side,"earlier");
  assert.equal(x.directory_observations.length,1);
  assert.equal(before("2026-12-09",[removal]).some(r=>r.form==="25-NSE"),false);
  assert.equal(before("2026-12-10",[removal]).some(r=>r.form==="25-NSE"),true);
});
test("local inputs, ticker reuse, bad links and lost readers cannot promote unobserved filers",()=>{
  const date="2026-12-25";
  const sample=eligible(m(date)).find(x=>x.symbol==="AATD");
  assert.equal(eligible({...m(date),policy:undefined}).length,0);
  assert.equal(vm.runInNewContext(code).directoryDisclosureIndex(m(date)).length,0);
  const later={cik:"0000789019"};
  assert.equal(before(date,[{ticker:"BOLD",later}]).length,0);
  const match=before(date,[{...nameChange,later}]);
  assert.ok(match.length && match.every(x=>x.directory_observations.length===1 &&
    x.directory_observations[0].side==="earlier"));
  for(const patch of [{published:date},{published:"2026-02-29"},{source:sample.source+"?change"},
    {date_source:"https://invalid.example/"},{index:sample.index.replace("/1782303/","/320193/")},
    {cik:"1782303"},{accession:"0000000000-26-000001"},{document:"../index.html"}]){
    const index=vm.runInNewContext(code,{disclosedLifecycle:()=>[{...sample,...patch}]});
    assert.equal(index.directoryDisclosureIndex(m(date)).length,0);
  }
});

test("Form 15 connects to the issuer only on publication and cannot imply an effective delisting",()=>{
  const filings=d=>before(d,[removal]).filter(r=>r.form==="15-12G");
  assert.equal(filings("2026-12-21").length,0);
  const items=filings("2026-12-22");
  assert.equal(items.length,1);
  const r=items[0];
  assert.equal(r.cik,"0001380106");
  assert.equal(r.symbol,"");
  assert.equal(r.published,"2026-12-21");
  assert.equal(r.filed,null);
  assert.equal(r.accepted,null);
  assert.equal(r.kind,"Registration");
  assert.equal(r.directory_observations[0].symbol,undefined);
  assert.equal(r.directory_observations[0].ticker,"RPID");
  assert.equal(r.source,"https://www.sec.gov/Archives/edgar/data/1380106/000119312526504224/d191311d1512g.htm");
});
