"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict"),vm=require("node:vm");
const records=JSON.parse(fs.readFileSync("research/issuer_risk_receipts.json","utf8"));
const read=vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+";issuerRiskReceipts");
const date="2026-12-20",ms="0000789019",apple="0000320193";
const find=(cik,before=date,topic="")=>read(records,cik,before,date,topic);
assert.equal(find(ms).length,4);
assert.equal(find(320193).length,3);
assert.equal(find("1").length,0);
assert.equal(find(ms,"2025-07-30").length,0);
assert.equal(find(ms,"2025-07-31").length,2);
assert.equal(find(ms,"2026-07-29").length,2);
assert.equal(find(ms,"2026-07-30").length,4);
assert.equal(find(apple,"2026-11-03","Infrastructure").length,0);
assert.equal(find(apple,"2026-11-04","Infrastructure").length,1);
assert.equal(find(apple,date,"Components").length,2);
assert.match(find(apple,date,"Infrastructure")[0].summary,/third-party cloud/);
assert.equal(find(ms)[0].url,"https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm");
assert.equal(find(apple)[0].index,"https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm");
assert.doesNotMatch(JSON.stringify(find(ms)),/aapl|320193/);
assert.doesNotMatch(JSON.stringify(find(apple)),/msft|789019/);
for(const record of records){
  const rows=find(record.cik);
  assert.equal(rows.filter(r=>r.accession===record.accession).length,record.items.length);
  assert.ok(rows.every(r=>r.cik===record.cik && r.filed<date && r.end<=r.filed));
}
for(const cik of ["0",{},null,[],[789019],true,"-1","1.0"]) assert.throws(()=>find(cik));
for(const bad of ["2099-01-01","2026-02-29","",null]) assert.throws(()=>find(ms,bad));
assert.throws(()=>find(ms,date,"Profit"));
assert.throws(()=>read(records.concat(records[0]),ms,date,date));
for(const patch of [{accession:"0"},{accession:"0000950170-26-100235"},{document:"../path"},
  {document:"aapl-20250630.htm"},{form:"10-Q"},{end:"2025-03-30"},{filed:"2026-12-21"},
  {filed:"2000-01-01"},{items:[null]},{items:[]},{items:[...records[0].items,records[0].items[0]]}]){
  assert.throws(()=>read([{...records[0],...patch}],ms,date,date));
}
