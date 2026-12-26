const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {read,analyse,receipts}=vm.runInNewContext(fs.readFileSync("research/indicators.js","utf8")+"\n"+
  fs.readFileSync("research/graphite.js","utf8")+";({read:publishedRiskHistory,analyse:portfolioHistory,receipts:riskPairReceipts})");
const complete=JSON.parse(fs.readFileSync("research/fx_reference_editions.json","utf8"));
// Preserve the original assertions for the exact historical report packet.
const editions=complete.filter(e=>e.release<="2026-12-20");
const cutoff="2026-12-20", last="2026-12-14";
const pair=(a="EUR",b="JPY",date=last,source=editions)=>read(source,cutoff,date,a,b);
const check=(value,target)=>assert.ok(Math.abs(value-target)<1e-10,value+" vs "+target);
const eur=pair(), report=analyse(eur.csv,cutoff,0,eur.opening);
assert.equal(eur.rows.length,65);
assert.equal(eur.opening,"2026-09-14");
assert.equal(report.data.length,61);
assert.equal(report.cadence.unobserved,3);
assert.equal(report.data.at(-1).day,"2026-12-11");
assert.equal(eur.rows.at(-1)[4],"https://www.federalreserve.gov/releases/h10/20261214/");
check(report.compound,1.0790/1.1549-1);
check(report.benchmarkReturn,154.4200/161.3300-1);
check(report.data[0].r,1.1542/1.1549-1);
check(report.data[0].b,154.42/155.11-1);
const table=receipts(eur,report);
assert.equal(table[1][6],"1.1549 USD/EUR");
assert.equal(table[1][7],"154.4200 JPY/USD");
assert.equal(table[1][13],"Opening");
assert.equal(table.filter(row=>row[13]==="ND").length,3);
assert.ok(table.slice(1).every(row=>row[2]<=last && row[1]<row[2] && row[3].includes("federalreserve.gov")));
check(table.slice(1).reduce((sum,row)=>sum+row[12],0),100*(report.compound-report.benchmarkReturn));
assert.throws(()=>receipts(eur,{data:report.data.slice(1)}),/align/);
assert.throws(()=>receipts(eur,{data:report.data.concat(report.data[0])}),/Unmatched/);
for(const row of editions.find(e=>e.source==="H10").rates) {
  const a=row[0], s=pair(a,a==="CHF"?"CAD":"CHF",cutoff);
  const result=analyse(s.csv,cutoff,0,s.opening);
  assert.equal(s.rows.length,65);
  assert.equal(result.data.length,61);
  const raw=editions.filter(e=>e.source==="H10").sort((x,y)=>x.release.localeCompare(y.release))
    .flatMap(e=>e.rates.find(row=>row[0]===a).slice(1)).filter(Boolean).map(Number);
  const ratio=raw.at(-1)/raw[0];
  check(result.compound,["AUD","EUR","GBP","NZD"].includes(a)?ratio-1:1/ratio-1);
}
assert.equal(pair("GBP","JPY","2026-12-13").rows.at(-1)[3],"2026-12-07");
assert.equal(pair("GBP","JPY","2026-11-02").rows.length,35);
assert.throws(()=>pair("EUR","USD"),/different/);
assert.throws(()=>pair("EUR","EUR"),/different/);
for(const d of ["2026-12-21","2026-11-31",null,""]) assert.throws(()=>pair("JPY","KRW",d),/date/);
assert.throws(()=>pair("EUR","BRL","2026-08-01"),/No H.10/);
assert.throws(()=>pair("EUR","BRL","2026-11-01"),/Fewer/);
assert.throws(()=>pair("EUR","JPY",last,editions.filter(e=>e.release!=="2026-11-16")),/missing/);
assert.throws(()=>pair("EUR","JPY",last,editions.concat(editions.find(e=>e.source==="H10"))),/validation/);
const bad=JSON.parse(JSON.stringify(editions));
const quotes=bad.find(e=>e.release===last).rates.find(row=>row[0]==="JPY");
quotes[1]=null;
assert.throws(()=>pair("EUR","JPY",last,bad),/Incomplete/);
quotes[1]="NaN";
assert.throws(()=>pair("EUR","JPY",last,bad),/validation/);
assert.equal(pair("EUR","JPY","2026-12-13",bad).rows.length,60);
console.log("Paired H.10 return histories, original quotes, release gates, cash-free gap attribution and failures passed.");

const extended=read(complete,"2026-12-25","2026-12-21","EUR","JPY");
assert.equal(extended.rows.length,70);
assert.equal(extended.rows.at(-1)[0],"2026-12-18");
const extendedReport=analyse(extended.csv,"2026-12-25",0,extended.opening);
assert.equal(extendedReport.data.length,66);
check(extendedReport.compound,1.0693/1.1549-1);
check(extendedReport.benchmarkReturn,154.42/161.67-1);
assert.equal(receipts(extended,extendedReport).at(-1)[7],"161.6700 JPY/USD");
const changed=structuredClone(complete);
changed[0].rates[5][5]="1.0704";
assert.throws(()=>read(changed,"2026-12-25","2026-12-21","EUR","JPY"),/validation/);
assert.equal(read(changed,"2026-12-25","2026-12-20","EUR","JPY").rows.length,65);
