const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const {annualReceipts,statementTags}=vm.runInNewContext(fs.readFileSync("research/valuation.js","utf8")+
  ";({annualReceipts,statementTags})");
function period(y){
  const values={assets:200,liabilities:120,cash:10,debt_current:10,debt_noncurrent:40,
    equity:80,operating_income:20,pretax_income:20,tax_expense:5,net_income:15};
  const evidence=Object.fromEntries(Object.keys(values).map(key=>[key,{tag:statementTags()[key][0],
    filed:(y+1)+"-02-01",accession:"0000000001-"+String(y+1).slice(2)+"-000001"}]));
  return {period_end:y+"-12-31",values,evidence};
}
function check(i,key,value) {
  const history=[period(2025),period(2024)];
  if(key) history[i].values[key]=value;
  const years=annualReceipts({cik:"0000000001",history},"2026-12-19");
  if(key)assert.equal(years[i].lines.find(x=>x.key===key).value,value);
  return Object.fromEntries(years[0].calculations.map(x=>[x.name,x.value]));
}
test("negative debt on either boundary invalidates invested capital and only the affected leverage",()=>{
  for (const year of [0,1]) for(const key of ["debt_current","debt_noncurrent","cash"]) {
    const r=check(year,key,-1);
    assert.equal(r["Estimated ROIC"],null);
    assert.equal(r["Long-term debt / equity"],year===1 || key==="cash"?.625:null);
    assert.equal(r.ROA,7.5);
    assert.equal(r.ROE,18.75);
    assert.ok(check(year,key,0)["Estimated ROIC"]>0);
  }
});
test("positive debt, capital and zero liabilities remain eligible",()=>{
  assert.equal(check()["Estimated ROIC"],12.5);
  assert.equal(check()["Liabilities / assets"],60);
  assert.equal(check(0,"liabilities",-1)["Liabilities / assets"],null);
  assert.equal(check(0,"liabilities",0)["Liabilities / assets"],0);
});
