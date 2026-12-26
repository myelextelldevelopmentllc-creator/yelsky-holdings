"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {publicOwnershipEvidence:observations,filingQueue}=require("../research/relationship_review.js");
const end="2026-12-20";
const filings=[
  ["2024-11-07","0001811210","0001628280-24-046263","2024-09-30","10-Q",1,["q3fy2410q-ex101.htm"]],
  ["2026-02-12","0001874178","0001874178-26-000008","2025-12-31","10-K",8,
    ["ex-2112025subsidiaries.htm","rivn-20251231.htm"]],
  ["2026-02-24","0001811210","0001628280-26-011053","2025-12-31","10-K",1,["fy25form10-kxex211.htm"]],
  ["2026-04-30","0001874178","0001874178-26-000035","2026-03-31","10-Q",2,["rivn-20260331.htm"]],
  ["2026-07-30","0001874178","0001874178-26-000054","2026-06-30","10-Q",1,["rivn-20260630.htm"]],
  ["2026-10-29","0001874178","0001874178-26-000066","2026-09-30","10-Q",1,["rivn-20260930.htm"]]
];

test("six SEC filings retain their filer, period, article and exclusive publication boundary",()=>{
  const all=observations(end,end);
  assert.equal(all.length,14);
  let total=0;
  for(const [date,cik,accession,period,form,count,docs] of filings) {
    const before=observations(date,end);
    assert.equal(before.length,total);
    assert.ok(before.every(r=>r.filed<date && r.accession!==accession));
    assert.deepEqual(observations(date,date),before);
    total+=count;
    const next=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
    assert.deepEqual(observations(next,end),all.slice(0,total));
    const source=all.filter(r=>r.accession===accession);
    assert.equal(source.length,count);
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/";
    assert.deepEqual([...new Set(source.map(r=>r.url))],docs.map(name=>root+name));
    for(const r of source) {
      assert.equal(r.cik,cik);
      assert.equal(r.end,period);
      assert.equal(r.form,form);
      assert.equal(r.filed,date);
      assert.equal(r.index,root+accession+"-index.htm");
      assert.ok(r.section && r.statement && r.issuer && r.party && r.target);
    }
  }
});

test("date validation and report ceiling fail closed",()=>{
  for(const invalid of ["","2026-02-29","2026-01-01T00:00:00Z",undefined,null,0,["2020-01-01"]]) {
    assert.throws(()=>observations(invalid,end));
    assert.throws(()=>observations("2024-05-22",invalid));
  }
  assert.throws(()=>observations("2026-12-21",end));
  assert.deepEqual(observations("2024-02-29",end),[]);
});

test("Lucid’s contract identifies a buyer, its later Exhibit 21 lists a subsidiary",()=>{
  const [contract,listing]=observations(end,end).filter(r=>r.cik==="0001811210");
  assert.equal(contract.when,"2024-10-01");
  assert.equal(contract.kind,"Supply agreement");
  assert.match(contract.party,/Panasonic/);
  assert.equal(contract.target,"Lucid USA, Inc.");
  assert.equal(listing.target,contract.target);
  assert.equal(listing.party,"Lucid Group, Inc.");
  assert.equal(listing.kind,"Listing");
  assert.equal(listing.when,"2025-12-31");
  assert.ok([contract,listing].every(r=>r.percent===null && r.basis===null));
  assert.match(contract.statement,/no ownership evidence/);
});

test("joint venture equity, accounting consolidation and subsidiary listings remain independent",()=>{
  const rows=observations(end,end).filter(r=>r.topic==="Rivian joint venture");
  const venture="Rivian and Volkswagen Group Technologies, LLC",spv="Rivian JV SPV, LLC";
  const listings=rows.filter(r=>r.kind==="Listing");
  assert.deepEqual(listings.map(r=>r.target),[spv,venture]);
  assert.ok(listings.every(r=>r.when===null && r.url.endsWith("ex-2112025subsidiaries.htm")));
  assert.deepEqual(rows.filter(r=>r.percent!==null).map(r=>[r.party,r.target,r.percent,r.basis]),[
    [spv,venture,"50","joint venture equity"],["Volkswagen Group",venture,"50","joint venture equity"]]);
  assert.ok(rows.filter(r=>r.kind!=="Equity").every(r=>r.percent===null && r.basis===null));
  const subsidiary=rows.find(r=>r.kind==="Subsidiary");
  assert.equal(subsidiary.target,spv);
  assert.match(subsidiary.statement,/wholly owned/);
  assert.match(rows.find(r=>r.kind==="Accounting").statement,/primary beneficiary/);
});

test("March deconsolidation and quarter-end interests have independent dates and bases",()=>{
  const mind=date=>observations(date,end).filter(r=>r.topic==="Mind Robotics");
  assert.equal(mind("2026-02-12").length,0);
  assert.deepEqual(mind("2026-02-13").map(r=>[r.kind,r.when]),[
    ["Equity","2025-11"],["Accounting","2025-12-31"]]);
  assert.equal(mind("2026-04-30").length,2);
  const accounting=mind(end).filter(r=>r.kind==="Accounting");
  assert.deepEqual(accounting.map(r=>[r.filed,r.when,r.percent]),[
    ["2026-02-12","2025-12-31",null],["2026-04-30","2026-03",null]]);
  assert.match(accounting[1].statement,/deconsolidated.*equity method/);
  const equity=mind(end).filter(r=>r.kind==="Equity");
  assert.ok(equity.every(r=>r.target==="Mind Robotics, Inc. and Mind Robotics, LLC"));
  assert.deepEqual(equity.map(r=>[r.when,r.percent,r.basis]),[
    ["2025-11","53.5","resulting equity interest"],["2026-03-31","37.6","shares outstanding"],
    ["2026-06-30","32.1","shares outstanding"],["2026-09-30","31.2","shares outstanding"]]);
});

test("display rows cannot change the private candidate queue or a later selection",()=>{
  const queue=JSON.stringify(filingQueue),original=observations(end,end),edited=observations(end,end);
  assert.ok(original.every(r=>!("candidate_id" in r || "decision" in r || "valid_from" in r)));
  for(const row of edited) Object.assign(row,{party:"edited",percent:"100",accession:"invalid",kind:"control"});
  edited.pop();
  assert.deepEqual(observations(end,end),original);
  assert.equal(JSON.stringify(filingQueue),queue);
});
