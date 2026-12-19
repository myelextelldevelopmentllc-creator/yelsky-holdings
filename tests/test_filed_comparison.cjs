const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const {annualReceipts,filedComparison}=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";({annualReceipts,filedComparison})");
function period(year,revenue,net_income){
  const values={revenue,net_income,assets:100,equity:50,operating_cash:30,capex:10,debt_current:2,debt_noncurrent:8};
  const evidence=Object.fromEntries(Object.keys(values).map(k=>[k,{tag:k.replaceAll("_",""),
    filed:year+"-08-01",accession:"0001193125-"+String(year).slice(2)+"-000001"}]));
  return {period_end:year+"-06-30",values,evidence};
}
const a=period(2026,100,20),b=period(2025,80,10),c=period(2024,50,5);
const years=(cut="2026-08-02")=>annualReceipts({cik:"789019",history:[c,b,a]},cut);
const income=()=>filedComparison(years(),0,"Income")[0];
const ratio=i=>filedComparison(years(),0,"Ratios")[i];
assert.equal(income().delta,20);
assert.equal(income().growth,25);
assert.equal(income().pairs[0][1].filed,"2025-08-01");
assert.equal(ratio(1).delta,10);
assert.equal(ratio(2).delta,20);
assert.equal(ratio(2).growth,null);
assert.equal(ratio(4).delta,0);
assert.equal(filedComparison(years(),2,"Income"),null);
assert.equal(filedComparison(years("2026-08-01"),0,"Income")[0].delta,null);
b.values.revenue=0;
assert.equal(income().growth,null);
assert.equal(income().delta,100);
b.values.revenue=-40;
assert.equal(income().growth,null);
b.evidence.revenue.tag="Revenues";
assert.equal(income().reason,"Tag changed");
assert.equal(income().delta,null);
c.evidence.equity.tag="EquityOther";
assert.equal(ratio(2).reason,"Tag changed");
assert.equal(ratio(2).delta,null);
assert.equal(ratio(1).delta,10);
delete b.evidence.capex;
assert.equal(ratio(0).delta,null);
assert.equal(filedComparison(annualReceipts({cik:"789019",history:[a,c]},"2026-08-02"),0,"Cash"),null);
console.log("Annual changes, receipt cutoff, incompatible tags, missing data, gaps, signs and return denominators passed.");
