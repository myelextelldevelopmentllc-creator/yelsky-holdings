const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const {publishedIndex:index,publishedAnnualFacts:facts,comparePublishedFacts:compare,publishedExhibits:exhibits}=
  vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+
    ";({publishedIndex,publishedAnnualFacts,comparePublishedFacts,publishedExhibits})");
const cik="0001811210",day="2026-12-19";
const packet=JSON.parse(fs.readFileSync("docs/blueprint/examples/lucid-relationship-candidates.json"));
const lead=packet.candidates[0];
assert.equal(exhibits(packet,cik,day).length,1);
assert.equal(exhibits(packet,"0000789019",day).length,0);
assert.equal(exhibits(packet,cik,"2026-02-25").length,0);
assert.equal(exhibits(packet,cik,"2026-02-26").length,1);
for(const url of [lead.evidence_url+"?x=1",lead.evidence_url.replace("www.sec.gov","example.org"),
  lead.evidence_url.replace("1811210","789019"),lead.evidence_url.replace("011053/","011053/../")]) {
  const candidate={...lead,evidence_url:url,target:{...lead.target,identity_evidence_url:url}};
  assert.equal(exhibits({...packet,candidates:[candidate]},cik,day).length,0);
}
const proof={filed:"2026-12-18",accession:"0001683168-26-009669",tag:"InterestExpense"};
const year=(amount,receipt=proof)=>({period_end:"2025-09-30",values:{interest_expense:amount},evidence:{interest_expense:receipt}});
const parse=(...rows)=>facts(rows,"0000038264",day);
assert.equal(index(cik,proof.accession,day,day),null);
assert.equal(index(cik,"../"+proof.accession,proof.filed,day),null);
assert.equal(parse(year(0)).size,1);
assert.equal(parse(year(1,{...proof,filed:day})).size,0);
assert.equal(parse(year(Infinity)).size,0);
assert.throws(()=>parse(year(1),year(1)));
const current=parse(year(0));
const changes=(...rows)=>compare(parse(...rows),current);
assert.equal(changes(year(49143)).changes[0].reason,"Value changed");
assert.equal(changes(year(0,{...proof,accession:"0001683168-25-009068"})).changes[0].reason,"Source changed");
assert.equal(changes(year(99,{...proof,tag:"InterestExpenseNonOperating"})).changes[0].reason,"Tag changed");
assert.equal(changes(year(0)).changes.length,0);
assert.equal(changes().onlyAfter,1);
assert.equal(changes({...year(5),period_end:"2024-09-30"}).matched,0);
console.log("CIK, SEC host, source cutoff, zero, duplicates, missing periods and three difference classes passed.");
