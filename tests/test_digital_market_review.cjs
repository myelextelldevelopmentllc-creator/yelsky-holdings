const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const desk=fs.readFileSync("research/desk.js","utf8"),src=fs.readFileSync("research/terminal.js","utf8");
const review=vm.runInNewContext(src.slice(src.indexOf("function filedRecords("),src.indexOf("function documentLink("))+
  desk.slice(desk.indexOf("function digitalMarketReview("),desk.indexOf("function mountDigitalMarketDashboard("))+
  ";digitalMarketReview");
const raw=JSON.parse(fs.readFileSync("research/digital_asset_filings.json","utf8"));
const before="2026-12-20";
for(const [day,count] of [["2026-05-05",0],["2026-05-06",1],["2026-08-03",2],["2026-11-02",3]])
  assert.equal(review(raw,before,day).length,count);
assert.equal(review(raw,"2026-11-02","2026-11-02").length,2);
const rows=review(raw,before,before);
assert.deepEqual(Array.from(rows,r=>r.units),[847666,846000,762099]);
assert.deepEqual(Array.from(rows,r=>r.fair),[70824007000,49672080000,51649675000]);
assert.deepEqual(Array.from(rows,r=>r.cost),[63945036000,63939306000,57686457000]);
assert.deepEqual(Array.from(rows,r=>r.difference),[6878971000,-14267226000,-6036782000]);
assert.equal(rows[0].asset,"BTC");
assert.equal(rows[0].source,"https://www.sec.gov/Archives/edgar/data/1050446/000105044626000060/R33.htm");
assert.equal(rows[0].index,"https://www.sec.gov/Archives/edgar/data/1050446/000105044626000060/0001050446-26-000060-index.htm");
assert.equal(review(raw,before,before,"oldest")[0].units,762099);
assert.equal(review(raw,before,before,"fair")[1].units,762099);
assert.equal(review(raw,before,before,"cost")[1].units,846000);
assert.equal(review(raw,before,before,"units")[1].units,846000);
for(const row of rows) {
  for(const field of ["price","priceUSD","venue","marketCap","volume"]) assert.ok(!(field in row));
}
for(const change of [{btc:0},{btc:2.5},{cost:null},{fair:-1},{unit:"USD"},{issuer:"Other Inc."},
  {asset:"ETH"},{cik:"0000000001"},{period:"2026-02-29"},{period:"2026-09-30"},{document:"//bad"},
  {document:"../R33.htm"},{filed:"2026-03-01"},{cost:Number.MAX_SAFE_INTEGER}])
  assert.throws(()=>review([{...raw[0],...change}],before,before));
assert.throws(()=>review([...raw,raw[0]],before,before),/duplicate/);
assert.throws(()=>review(raw,before,before,"price"),/sort/);
assert.throws(()=>review(raw,before,"2026-12-21"),/cutoff/);
console.log("Bitcoin units, signed issuer differences, filing gates, sorting and stale input checks passed.");
