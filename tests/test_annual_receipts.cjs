const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const fn=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";annualReceipts");
function period(year,values){
  return {period_end:year+"-09-30",values,evidence:Object.fromEntries(Object.keys(values).map(k=>
    [k,{filed:year+"-11-01",tag:k.replaceAll("_",""),accession:"0001193125-26-000001"}]))};
}
const current=period(2026,{net_income:10,assets:120,equity:60,debt_current:2,debt_noncurrent:18,cash:10,
  operating_cash:20,capex:5,interest_expense:2,operating_income:20,tax_expense:5,pretax_income:20,revenue:0});
const prior=period(2025,{assets:80,equity:40,cash:10,debt_current:1,debt_noncurrent:19});
const calc=(prev=prior)=>fn({cik:"0000000123",history:[prev,current]},"2026-11-02")[0];
assert.equal(calc().lines.length,25);
assert.equal(calc().lines[0].value,0);
assert.equal(calc().lines[0].url,"https://www.sec.gov/Archives/edgar/data/123/000119312526000001/0001193125-26-000001-index.htm");
const values=()=>calc().calculations.map(x=>x.value);
assert.equal(values().join("/"),"15/10/20/25/0.3333333333333333//10");
assert.equal(calc(period(2024,prior.values)).calculations[1].value,null);
assert.throws(()=>calc(current),/Duplicate/);
current.evidence.revenue.filed="2026-11-02";
assert.equal(calc().lines[0].url,undefined);
current.values.equity=-1;
current.values.interest_expense=0;
current.values.tax_expense=-1;
for(const i of [2,3,4,6]) assert.equal(values()[i],null);
delete current.evidence.capex;
assert.equal(values()[0],null);
console.log("25 annual lines, cutoff, receipts, average balances, estimated ROIC and invalid bases passed.");
