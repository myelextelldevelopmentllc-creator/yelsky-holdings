const assert=require("node:assert/strict"), fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/valuation.js","utf8");
const bridge=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";periodBridge");
const receipt={filed:"2026-11-03",accession:"0000320193-26-000026",tag:"Revenues"};
const q={form:"10-Q",status:"available",period_end:"2026-06-27",filed:"2026-07-31",accession:"0000320193-26-000020"};
const item={filed:q.filed,accession:q.accession,tag:"Revenues",basis:"year_to_date",key:"revenue",value:100,
  unit:"USD",start:"2025-09-28",end:q.period_end};
const row={cik:"320193",history:[{period_end:"2026-09-26",values:{revenue:100},evidence:{revenue:receipt}},
  {period_end:"2025-09-27",values:{},evidence:{}}],quarterly_filing:{...q,facts:[item]}};
const calc=(r=row,cut="2026-11-04")=>bridge(r,cut).lines[0];
assert.equal(calc().derived,0);
assert.equal(calc(row,"2026-11-03").derived,null);
assert.throws(()=>calc(row,"2026-07-31"));
assert.equal(bridge(row,"2026-11-04").ttm,null);
for(const edit of [x=>x.history.pop(),x=>x.quarterly_filing.facts.push(item),
  x=>x.history[0].evidence.revenue.tag="SalesRevenueNet",
  ...[{unit:"shares"},{filed:"2026-07-29"},{value:null},{start:"2025-09-29"},{end:"2026-06-28"},
    {basis:"three_months"},{accession:receipt.accession}].map(p=>x=>Object.assign(x.quarterly_filing.facts[0],p))]){
  const copy=structuredClone(row);edit(copy);assert.equal(calc(copy).derived,null);
}
const cash=structuredClone(row);
cash.history=[{period_end:"2025-09-27",values:{operating_cash:20,capex:6},evidence:{}}];
const a=cash.history[0], t=cash.trailing={status:"available",annual_end:a.period_end,period_end:q.period_end,
  comparable_end:"2025-06-28",operating_cash:24,capex:8,free_cash_flow:16,current_ytd_fcf:7,prior_ytd_fcf:5,
  evidence:{current:[],prior:[]}};
cash.quarterly_filing.facts=[];
for(const [key,tag,value] of [["operating_cash","NetCashProvidedByUsedInOperatingActivities",11],
  ["capex","PaymentsToAcquirePropertyPlantAndEquipment",4]]){
  a.evidence[key]={filed:"2025-10-31",accession:"0000320193-25-000026",tag};
  cash.quarterly_filing.facts.push({...item,key,tag,value});
  for(const list of Object.values(t.evidence))list.push({tag,filed:item.filed,accession:item.accession});
}
assert.equal(bridge(cash,"2026-08-01").ttm.fcf,16);
for(const edit of [x=>x.prior_ytd_fcf++,x=>x.capex++,x=>x.evidence.prior[0].filed="2026-08-01",
 x=>x.evidence.current[0].accession=receipt.accession,x=>x.comparable_end="2024-06-28"]){
 const copy=structuredClone(cash);edit(copy.trailing);assert.equal(bridge(copy,"2026-08-01").ttm,null);
}
console.log("Derived zero, revisions, duplicates, cutoff, tag, currency, dates and trailing cash reconciliation passed.");
