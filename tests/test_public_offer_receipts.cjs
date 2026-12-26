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
assert.equal(start.subject.bidder,"Shenandoah Acquisition Corporation");
assert.equal(start.subject.parent,"Eli Lilly and Company");
assert.equal(start.subject.issuer,"Sigilon Therapeutics, Inc.");
assert.equal(start.subject.issuerCIK,"0001821323");
assert.equal(start.rows[0].role,"Bidder parent");
assert.equal(start.rows[0].event_date,"2023-07-13");
assert.equal(start.rows[0].price_share,"14.92");
assert.equal(start.rows[0].cvr_max,"111.64");
assert.match(start.rows[0].withdrawal,/until expiry/);
assert.match(start.rows[0].expiry,/August 9, 2023/);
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
assert.equal(result.already_owned,211110);
assert.equal(result.combined_pct,76.61);
assert.match(result.outcome,/Merger expected/);
assert.equal(result.event_date,null);
assert.equal(visible("sigilon","2023-08-11","2023-08-11").rows.at(-1).step,"Final result");
const completion=visible("sigilon","2023-08-11").rows.at(-1);
assert.equal(completion.step,"Completion");
assert.equal(completion.cik,"0001821323");
assert.equal(completion.role,"Target");
assert.equal(completion.event_date,"2023-08-11");
assert.equal(completion.index,"https://www.sec.gov/Archives/edgar/data/1821323/000119312523210739/0001193125-23-210739-index.htm");
assert.equal(visible("sequans","2024-02-22").rows.at(-1).step,"Amendment 1");
assert.match(visible("sequans","2023-10-04").rows.at(-1).description,/rights for holders/);
const ended=visible("sequans","2024-02-23");
assert.equal(ended.subject.bidder,"Renesas Electronics Europe GmbH");
assert.equal(ended.subject.parent,"Renesas Electronics Corporation");
assert.equal(ended.subject.issuerCIK,"0001383395");
assert.equal(ended.rows[0].price_share,"0.7575");
assert.equal(ended.rows[0].price_ads,"3.03");
assert.equal(ended.rows[0].shares_per_ads,4);
assert.match(ended.rows[1].withdrawal,/November 10/);
assert.equal(ended.rows[1].outcome,undefined);
assert.equal(ended.rows[2].event_date,"2024-02-22");
assert.equal(ended.rows.at(-1).step,"Termination");
assert.match(ended.rows.at(-1).description,/omitted/);
assert.equal(ended.rows.some(r=>r.step==="Completion"),false);
const early=visible("tenaya","2024-03-17");
assert.equal(early.estimated,46500000);
assert.equal(early.rows[0].event_date,"2024-02-07");
assert.equal(early.rows[0].filed,"2024-02-08");
assert.equal(early.rows[0].offering_price,49998002);
assert.equal(early.rows[0].discounts,3000013);
assert.equal(early.rows[0].before_expenses,46997989);
assert.equal(early.net,null);
assert.equal(early.variance,null);
const actual=visible("tenaya","2024-03-18");
assert.equal(actual.net,46500000);
assert.equal(actual.rows[1].event_date,"2024-02");
assert.equal(actual.rows[2].event_date,"2024-02-12");
assert.equal(actual.gross,null);
assert.equal(actual.variance,0);
assert.equal(actual.accounted,null);
assert.equal(actual.remainder,null);
const announced=visible("gvi","2007-03-28");
assert.equal(announced.gross,33900000);
assert.equal(announced.net,31500000);
assert.equal(announced.uses[1].actual,null);
assert.equal(announced.uses[1].delta,null);
assert.equal(announced.accounted,1150000);
assert.equal(announced.rows[0].reinvested,600000);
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
const cutoff="2026-12-20";
for(const [id,changes] of [
  [2,{cik:"0001821323"}],[2,{document:"other.htm"}],[6,{cik:"0000059478"}],
  [5,{step:"Completion"}],[5,{filed:"2023-08-09"}],[5,{tendered:1718494}],[5,{tender_pct:68.24}],
  [4,{accession:rows[3].accession}],[8,{outcome:"Completed"}],[7,{price_ads:"0.7575"}],
  [10,{event_date:"2024-02-23"}],[10,{event_date:"2024-02-30"}],[9,{price_warrant:"4.500"}],
  [9,{shares:8888891}],[9,{estimated_net:46500001}],[11,{event_date:"2024-02-12"}],
  [11,{reported_net:46997989}],[1,{reinvested:0}],[0,{description:"=invalid"}]
]) {
  const copy=JSON.parse(JSON.stringify(rows));
  Object.assign(copy[id],changes);
  assert.throws(()=>review(copy,cutoff,cutoff,rows[id].deal),/SEC|source receipts/);
}
const duplicate=rows.concat({...rows[2],filed:"2025-01-01",document:"other.htm"});
assert.throws(()=>review(duplicate,cutoff,"2023-07-14","sigilon"),/SEC/);
assert.throws(()=>review(rows.slice(1),cutoff,cutoff,"gvi"),/Incomplete SEC/);
assert.equal(review(rows.slice().reverse(),cutoff,cutoff,"gvi").remainder,15650000);
const copy=visible("gvi",cutoff);
copy.subject.issuer="Someone else";
copy.rows[0].uses[0][2]=0;
assert.equal(visible("gvi",cutoff).rows[0].uses[0][2],1150000);
assert.equal(visible("gvi",cutoff).subject.issuer,"GVI Security Solutions, Inc.");
console.log("Tender chronology, termination, dated proceeds, duplicate receipts and allocation boundaries passed.");
