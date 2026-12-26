"use strict";
const fs=require("node:fs"), test=require("node:test"), assert=require("node:assert/strict"), vm=require("node:vm");
const code=fs.readFileSync("research/interface.js","utf8");
const {sec,query,table}=vm.runInNewContext(code.slice(code.indexOf("function secIdentifierReview("),
  code.indexOf("function issuerAdsEvidence("))+";({sec:secIdentifierReview,query:adsAnnualDisclosures,table:adsEvidenceExport})");
const asOf="2026-12-25";
const lookup=(text,day=asOf,before=asOf,rows=[])=>query(sec(rows,text),day,before);
const plain=x=>JSON.parse(JSON.stringify(x));

test("four SEC 20-F covers retain issuer, instrument, units, date, source and correct filing agent",()=>{
  const expected=[
    ["ARM","0001973239",1,1064055252,"2026-03-31","2026-05-26","16:35:23","0001973239-26-000097","arm-20260331.htm"],
    ["ARM","0001973239",1,1056513738,"2025-03-31","2025-05-28","16:11:09","0001973239-25-000016","arm-20250331.htm"],
    ["ADXN","0001574232",120,147831814,"2025-12-31","2026-05-15","16:00:46","0001104659-26-062447","adxn-20251231x20f.htm"],
    ["ADXN","0001574232",120,128292969,"2024-12-31","2025-05-15","16:01:57","0001104659-25-049380","adxn-20241231x20f.htm"]
  ];
  const rows=[...lookup("arm@nasdaq"),...lookup("CIK: 1574232")];
  assert.equal(rows.length,4);
  const csv=table(rows,asOf,asOf);
  assert.equal(csv.length,5);
  for(const [i,values] of expected.entries()) {
    const [ticker,cik,ratio,count,end,filed,time,acc,path]=values;
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+acc.replaceAll("-","")+"/";
    const evidence=[ticker,"Nasdaq","American depositary share",ratio,count,end,"20-F",
      filed,filed+" "+time+" ET",acc,root+acc+"-index.htm",root+path,asOf,asOf];
    assert.deepEqual(plain(csv[i+1]),[ticker==="ARM"?"Arm Holdings plc":"Addex Therapeutics Ltd",cik,...evidence]);
    assert.equal(rows[i].adsOutstanding,undefined);
    assert.equal(rows[i].figi,undefined);
    assert.equal(rows[i].price,undefined);
  }
});

test("inclusive known-through day is bounded by the exclusive report cutoff",()=>{
  for(const [ticker,filed] of [["ARM","2026-05-26"],["ADXN","2026-05-15"]]) {
    const date=new Date(filed+"T00:00Z");
    const next=new Date(+date+86400000).toISOString().slice(0,10);
    const prev=new Date(+date-86400000).toISOString().slice(0,10);
    assert.equal(lookup(ticker,prev).length,1);
    assert.equal(lookup(ticker,filed).length,2);
    assert.equal(lookup(ticker,filed,filed).length,1);
    assert.equal(lookup(ticker,filed,next).length,2);
    assert.equal(lookup(ticker,next,filed).length,0);
    for(const bad of [0,"2026-02-29","2026-02-31","2026-05-15T00:00Z",null,{}]) {
      assert.equal(lookup(ticker,bad).length,0);
      assert.equal(lookup(ticker,prev,bad).length,0);
    }
  }
});

test("directory absence cannot create a listing or bind a reused ticker",()=>{
  const rows=[{cik:"0000000123",ticker:"ARM",exchange:"NASDAQ",name:"Unrelated"}];
  assert.equal(lookup("ARM",asOf,asOf,rows).length,0);
  rows.push({cik:"0001973239",ticker:"ARM",exchange:"NASDAQ",name:"Arm"});
  assert.equal(lookup("ARM",asOf,asOf,rows).length,0);
  assert.equal(lookup("1973239",asOf,asOf,rows).length,2);
  for(const text of ["A","AR","ARM/USD","ARM@NYSE","1574232@SIX","MSFT","000","<script>"])
    assert.equal(lookup(text).length,0);
  assert.equal(query({ticker:"ARM",cik:"0001574232"},asOf,asOf).length,0);
  const before=JSON.stringify(rows);
  const copy=lookup("0001574232",asOf,asOf,rows);
  copy[0].issuer="mutated";
  assert.equal(lookup("adxN")[0].issuer,"Addex Therapeutics Ltd");
  assert.equal(JSON.stringify(rows),before);
});
