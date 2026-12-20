const fs=require("node:fs"),assert=require("node:assert/strict"),vm=require("node:vm");
const source=fs.readFileSync("research/terminal.js","utf8");
const rows=JSON.parse(fs.readFileSync("research/offer_receipts.json","utf8"));
const review=vm.runInNewContext(source.slice(source.indexOf("function filedRecords("),
  source.indexOf("function mountPublicOffers("))+";publicOfferReview");
const visible=(deal,day,before="2026-12-20")=>review(rows,before,day,deal);
assert.equal(rows.length,13);
assert.equal(visible("sigilon","2023-07-12").rows.length,0);
const start=visible("sigilon","2023-07-13");
assert.equal(start.rows.length,1);
assert.match(start.rows[0].description,/\$14\.92.*\$111\.64/);
assert.equal(start.rows[0].source,"https://www.sec.gov/Archives/edgar/data/59478/000119312523186293/d497638dex99a1a.htm");
const changed=visible("sigilon","2023-08-01");
assert.deepEqual(Array.from(changed.rows,r=>r.step),["Offer","Amendment 1","Amendment 2"]);
assert.match(changed.rows[1].description,/security identifier/);
assert.match(changed.rows[2].description,/complaints/);
const result=visible("sigilon","2023-08-10").rows.at(-1);
assert.equal(result.step,"Final result");
assert.equal(result.tendered,1718493);
assert.equal(result.tender_pct,68.23);
assert.equal(visible("sigilon","2023-08-11","2023-08-11").rows.at(-1).step,"Final result");
const completion=visible("sigilon","2023-08-11").rows.at(-1);
assert.equal(completion.step,"Completion");
assert.equal(completion.cik,"0001821323");
assert.equal(completion.index,"https://www.sec.gov/Archives/edgar/data/1821323/000119312523210739/0001193125-23-210739-index.htm");
assert.equal(visible("sequans","2024-02-22").rows.at(-1).step,"Amendment 1");
assert.match(visible("sequans","2023-10-04").rows.at(-1).description,/rights for holders/);
const ended=visible("sequans","2024-02-23");
assert.equal(ended.rows.at(-1).step,"Termination");
assert.match(ended.rows.at(-1).description,/omitted/);
assert.equal(ended.rows.some(r=>r.step==="Completion"),false);
const early=visible("tenaya","2024-03-17");
assert.equal(early.estimated,46500000);
assert.equal(early.net,null);
assert.equal(early.variance,null);
const actual=visible("tenaya","2024-03-18");
assert.equal(actual.net,46500000);
assert.equal(actual.variance,0);
assert.equal(actual.accounted,null);
assert.equal(actual.remainder,null);
const announced=visible("gvi","2007-03-28");
assert.equal(announced.gross,33900000);
assert.equal(announced.net,31500000);
assert.equal(announced.uses[1].actual,null);
assert.equal(announced.uses[1].delta,null);
assert.equal(announced.accounted,1150000);
assert.equal(announced.remainder,null);
const spent=visible("gvi","2007-03-29");
assert.equal(spent.accounted,15850000);
assert.equal(spent.uses[0].planned,null);
assert.equal(spent.uses[1].delta,0);
assert.equal(spent.remainder,15650000);
for(const invalid of [null,"","2026-02-29","2026-12-21"])
  assert.throws(()=>visible("sigilon",invalid),/cutoff/);
for(const mutate of [
  x=>x.push(x[0]),x=>x[0].cik="0",x=>x[0].document="../other.htm",
  x=>x[0].accession="0000000000-06-000000",x=>x[0].filed="2004-13-01",
  x=>x[1].reported_net=40000000,x=>x[0].uses[1][1]=-20,x=>x[1].uses[1][2]=3.5,
  x=>x[0].uses.push(x[0].uses[1]),x=>x[1].uses[2][2]=50000000
]) {
  const copy=JSON.parse(JSON.stringify(rows));mutate(copy);
  assert.throws(()=>review(copy,"2026-12-20","2026-12-20","gvi"),/SEC|source receipts/);
}
assert.throws(()=>visible("constructor","2026-01-02"),/source receipts/);
console.log("Tender chronology, termination, dated proceeds, duplicate receipts and allocation boundaries passed.");
