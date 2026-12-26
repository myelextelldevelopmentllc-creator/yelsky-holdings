const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const joined=["valuation","terminal"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const {annualReceipts,issuerReturnDrivers}=vm.runInNewContext(joined+";({annualReceipts,issuerReturnDrivers})");
const period=(year,values)=>({period_end:year+"-09-30",values,evidence:Object.fromEntries(
  Object.keys(values).map(k=>[k,{filed:year+"-10-31",accession:"0000000001-"+(year%100)+"-000123",
    tag:k.replaceAll("_",""),start:["net_income","revenue","operating_income","tax_expense","pretax_income"].includes(k)?
      (year-1)+"-10-01":null}]))});
function input() {
  return {cik:"0000000001",history:[
    period(2025,{assets:80,equity:40,debt_current:1,debt_noncurrent:19,cash:10}),
    period(2026,{net_income:10,assets:120,equity:60,revenue:200,operating_income:20,
      pretax_income:20,tax_expense:5,debt_current:2,debt_noncurrent:18,cash:10})]};
}
const review=x=>{
  const years=annualReceipts(x,"2026-11-01");
  return {diagnostic:issuerReturnDrivers(years)[0],
    values:Object.fromEntries(years[0].calculations.map(c=>[c.name,c.value]))};
};
let {diagnostic,values}=review(input());
assert.equal(values.ROA,10);
assert.equal(values.ROE,20);
assert.equal(values["Estimated ROIC"],25);
assert.equal(values.ROA,diagnostic.roa);
assert.equal(values.ROE,diagnostic.roe);
for(const change of [{accession:"0000000001-25-000456"},{filed:"2025-11-01"}]) {
  const changed=input();
  Object.assign(changed.history[0].evidence.equity,change);
  const result=review(changed);
  assert.equal(result.values.ROA,null);
  assert.equal(result.values.ROE,null);
  assert.match(result.diagnostic.reason,change.filed?/Incomplete inputs/:/Different filings/);
  assert.equal(result.values["Long-term debt / equity"],1/3);
}
const shifted=input();
for(const key of ["net_income","revenue","operating_income","pretax_income","tax_expense"])
  shifted.history[1].evidence[key].start="2025-10-08";
const mismatch=review(shifted);
assert.match(mismatch.diagnostic.reason,/Duration does not follow/);
assert.equal(mismatch.values.ROA,null);
assert.equal(mismatch.values.ROE,null);
assert.equal(mismatch.values["Estimated ROIC"],null);
const partial=input();
delete partial.history[0].values.equity;
assert.equal(review(partial).values.ROA,10);
assert.equal(review(partial).values.ROE,null);
const partial2=input();
delete partial2.history[0].values.assets;
assert.equal(review(partial2).values.ROA,null);
assert.equal(review(partial2).values.ROE,20);
const loss=input();
loss.history[1].values.net_income=-10;
assert.equal(review(loss).values.ROA,-10);
assert.equal(review(loss).values.ROE,-20);
console.log("Return periods, independent single ratios and conflicting opening receipts passed.");
