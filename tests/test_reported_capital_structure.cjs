const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/terminal.js","utf8");
const raw=fs.readFileSync("research/issuer_debt_series.json","utf8");
const review=vm.runInNewContext(src.slice(src.indexOf("function filedRecords("),
  src.indexOf("function mountCapitalStructure("))+";reportedCapitalStructure");
const cut="2026-12-20",records=JSON.parse(raw),at=through=>review(records,cut,through);
assert.equal(review(records,"2024-11-01","2024-11-01").annual.length,0);
assert.equal(at("2024-11-01").annual.length,1);
assert.equal(at("2025-05-11").issues.length,0);
const issuance=at("2025-05-12");
assert.equal(issuance.annual.length,1);
assert.equal(issuance.issues.length,1);
const [issue]=issuance.issues;
assert.equal(issue.series.length,4);
assert.equal(issue.principal,4500);
assert.equal(issue.coupon,194.5);
assert.equal(issue.rate.toFixed(3),"4.322");
assert.equal(issue.source,"https://www.sec.gov/Archives/edgar/data/320193/000114036125018400/ef20048691_ex4-1.htm");
assert.deepEqual(Array.from(issue.series,r=>r[1]),[400,420,450,475]);
assert.equal(at("2025-10-30").annual[0].period,"2024-09-28");
const fy25=at("2025-10-31").annual[0];
assert.equal(fy25.issue.source,issue.source);
assert.equal(fy25.earlierPrincipal+issue.principal,91281);
assert.equal(fy25.current,12350);
assert.equal(fy25.due[0],12393);
assert.equal(at("2026-11-02").annual.length,2);
const all=at("2026-11-03").annual;
assert.equal(all.length,3);
assert.equal(all[0].index,"https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm");
assert.equal(all[0].issue,undefined);
assert.equal(all[0].current,9906);
assert.equal(all[0].due[0],9991);
assert.equal(all[1].section,"Note 9 · Debt and consolidated balance sheets");
for(const [idx,period,face,book,paper,equity,debt,capital,ratio] of [
  [0,"2026-09-26",78678,78114,1997,112093,80111,192204,"41.68"],
  [1,"2025-09-27",91281,90678,7979,73733,98657,172390,"57.23"],
  [2,"2024-09-28",97341,96662,9967,56950,106629,163579,"65.19"]
]) {
  const r=all[idx];
  assert.equal(r.period,period);
  assert.equal(r.principal,face);
  assert.equal(r.due.reduce((a,b)=>a+b,0),face);
  assert.equal(r.carrying,book);
  assert.equal(r.current+r.noncurrent,book);
  assert.equal(r.commercial,paper);
  assert.equal(r.equity,equity);
  assert.equal(r.debt,debt);
  assert.equal(r.capital,capital);
  assert.equal(r.share.toFixed(2),ratio);
}
assert.throws(()=>at("2026-12-21"));
for(const corrupt of [
  r=>r[0].unit="USD",r=>r[0].cik="0000789019",r=>r[1].series[0][2]++,
  r=>r[1].series[0][0]="2025-05-11",r=>r[1].series[0][1]=null,
  r=>r[1].series[0][0]=r[1].series[1][0],r=>r[2].period="2025-09-31",
  r=>r[2].newPrincipal=4499,r=>r[2].issue=r[0].accession,r=>r[2].earlierPrincipal++,
  r=>r[3].commercial=-1,r=>r[3].cpRate="3.8",r=>r[3].principal++,
  r=>r[3].discount=277,r=>r[3].current++,r=>r[3].noncurrent++,
  r=>r[3].retained++,r=>r[3].assets++,r=>r[3].due.pop(),r=>r[3].due[1]++,
  r=>r.push(r[0]),r=>r.splice(1,1)]) {
  const rows=JSON.parse(raw);
  corrupt(rows);
  assert.throws(()=>review(rows,cut,cut));
}
const negative={...records[3],assets:records[3].liabilities-1,retained:-98394,equity:-1};
assert.equal(review([negative],cut,cut).annual[0].share,null);
