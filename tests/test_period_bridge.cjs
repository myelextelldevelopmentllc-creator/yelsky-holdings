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

// Reported amounts are USD millions in the filings linked in docs/PERIOD_BRIDGE.md.
// The inline inputs stand for specific SEC amounts, not a live API response.
const tags={
  revenue:"RevenueFromContractWithCustomerExcludingAssessedTax", gross_profit:"GrossProfit",
  operating_income:"OperatingIncomeLoss", net_income:"NetIncomeLoss",
  operating_cash:"NetCashProvidedByUsedInOperatingActivities",capex:"PaymentsToAcquirePropertyPlantAndEquipment"
};
const examples=[
  {ticker:"MSFT",cik:"0000789019",annual:["2025-07-01","2026-06-30","2026-07-29","0001193125-26-323660"],
   quarter:["2026-07-01","2026-09-30","2026-10-28","0001193125-26-436133"],priorEnd:"2025-09-30",
   basis:"three_months",cutoff:"2026-10-29",fcf:59957,values:{
     revenue:[331839,92279,77673,346445],gross_profit:[225465,62559,53630,234394],
     operating_income:[155237,45915,37961,163191],net_income:[133749,36629,27747,142631],
     operating_cash:[182935,58000,45057,195878],capex:[115948,39367,19394,135921]}},
  {ticker:"AAPL",cik:"0000320193",annual:["2024-09-29","2025-09-27","2025-10-31","0000320193-25-000079"],
   quarter:["2025-09-28","2026-06-27","2026-07-31","0000320193-26-000020"],priorEnd:"2025-06-28",
   basis:"year_to_date",cutoff:"2026-08-01",fcf:136683,values:{
     revenue:[416161,364357,313695,466823],gross_profit:[195201,178782,146860,227123],
     operating_income:[133050,122432,100623,154859],net_income:[112010,101464,84544,128930],
     operating_cash:[111482,116996,81754,146724],capex:[12715,6799,9473,10041]}},
];
function example(spec) {
  const {cik,ticker,basis}=spec;
  const [begin,period_end,filed,accession]=spec.annual;
  const [start,end,qFiled,qAcc]=spec.quarter;
  const year={period_end,period_starts:{},evidence:{},values:{}};
  const filing={status:"available",form:"10-Q",cik,period_end:end,filed:qFiled,accession:qAcc,
    facts:[],comparative_facts:[],source_url:"https://www.sec.gov/Archives/edgar/data/"+
    Number(cik)+"/"+qAcc.replaceAll("-","")+"/"+qAcc+"-index.html"};
  for(const [key,[fy,here,prior]] of Object.entries(spec.values)) {
    const tag=tags[key];
    year.values[key]=fy*1e6;
    year.period_starts[key]=begin;
    year.evidence[key]={tag,filed,accession};
    const fact={key,basis,unit:"USD",tag,filed:qFiled,accession:qAcc};
    filing.facts.push({...fact,start,end,value:here*1e6});
    filing.comparative_facts.push({...fact,cik,form:"10-Q",taxonomy:"us-gaap",
      start:begin,end:spec.priorEnd,value:prior*1e6});
  }
  return {cik,ticker,history:[year],quarterly_filing:filing};
}
for(const spec of examples) {
  const input=example(spec), unchanged=JSON.stringify(input);
  const computed=bridge(input,spec.cutoff);
  assert.equal(JSON.stringify(input),unchanged);
  assert.equal(computed.flows.length,6);
  assert.equal(computed.derivedFCF,spec.fcf*1e6);
  assert.equal(computed.ttm,null);
  assert.equal(computed.conflict,false);
  assert.throws(()=>bridge(input,spec.quarter[2]),/cutoff/);
  for(const [key,values] of Object.entries(spec.values)) {
    const line=computed.flows.find(r=>r.key===key);
    assert.equal(line.annual.value,values[0]*1e6);
    assert.equal(line.current.value,values[1]*1e6);
    assert.equal(line.prior.value,values[2]*1e6);
    assert.equal(line.value,values[3]*1e6);
    assert.equal(line.end,spec.quarter[1]);
    assert.equal(Date.parse(line.start),Date.parse(spec.priorEnd)+86400000);
    assert.equal(line.current.url,computed.url);
    assert.equal(line.current.url,line.prior.url);
    assert.ok(line.annual.url.endsWith("/"+spec.annual[3]+"-index.htm"));
    assert.ok(line.prior.url.endsWith("/"+spec.quarter[3]+"-index.htm"));
  }
  for(const change of [
    o=>{delete o.quarterly_filing.comparative_facts;},
    o=>{delete o.history[0].period_starts.revenue;},
    o=>{o.history[0].period_starts.revenue="2025-02-30";},
    o=>{o.history[0].evidence.revenue.start="2025-01-01";},
    o=>{o.history[0].evidence.revenue.filed=spec.cutoff;},
    o=>{o.history[0].evidence.revenue.accession=spec.quarter[3];},
    o=>{o.quarterly_filing.comparative_facts.push(o.quarterly_filing.comparative_facts[0]);},
    o=>{o.quarterly_filing.facts.push(o.quarterly_filing.facts[0]);},
    o=>{o.quarterly_filing.facts[0].cik="999";},
    o=>{o.quarterly_filing.facts[0].start=spec.annual[1];},
    ...[{cik:"999"},{accession:spec.annual[3]},{filed:spec.annual[2]},{form:"10-Q/A"},
        {currency:"EUR"},{unit:"shares"},{taxonomy:"dei"},{tag:"Revenues"},{value:null},{value:Infinity},
        {basis:"point_in_time"},{start:"2025-01-01"},{end:"2025-02-30"},{end:spec.annual[1]}]
      .map(p=>o=>Object.assign(o.quarterly_filing.comparative_facts[0],p)),
  ]) {
    const bad=example(spec);
    change(bad);
    assert.equal(bridge(bad,spec.cutoff).flows.some(f=>f.key==="revenue"),false);
  }
  const mismatched=example(spec);
  mismatched.quarterly_filing.cik="999";
  assert.throws(()=>bridge(mismatched,spec.cutoff));
  mismatched.quarterly_filing.cik=spec.cik;
  mismatched.quarterly_filing.source_url="https://www.sec.gov/Archives/edgar/data/999/";
  assert.throws(()=>bridge(mismatched,spec.cutoff));
  const negative=example(spec);
  negative.quarterly_filing.comparative_facts.at(-1).value=-1;
  assert.equal(bridge(negative,spec.cutoff).derivedFCF,null);
  const mixed=example(spec);
  mixed.history[0].evidence.capex.accession="0000000001-25-000001";
  assert.equal(bridge(mixed,spec.cutoff).derivedFCF,null);
}
const yearOnly=structuredClone(row);
yearOnly.history[0].period_starts={revenue:"2025-09-28"};
const full=bridge(yearOnly,"2026-11-04");
assert.equal(full.flows.length,1);
assert.equal(full.flows[0].value,100);
assert.equal(full.flows[0].start,"2025-09-28");
assert.equal(full.flows[0].end,"2026-09-26");
assert.equal(full.flows[0].current,undefined);
// Published FCF can be internally consistent but conflict with the supplied
// comparative cash receipts. Withhold it instead of silently choosing a source.
const disputed=structuredClone(cash);
disputed.history[0].period_starts={operating_cash:"2024-09-29",capex:"2024-09-29"};
disputed.quarterly_filing.cik=cash.cik;
disputed.quarterly_filing.comparative_facts=disputed.quarterly_filing.facts.map((r,i)=>({
  ...r,cik:cash.cik,form:"10-Q",taxonomy:"us-gaap",start:"2024-09-29",end:"2025-06-28",value:i?2:9}));
const mismatch=bridge(disputed,"2026-08-01");
assert.ok(mismatch.conflict);
assert.equal(mismatch.ttm,null);
assert.equal(mismatch.derivedFCF,null);
disputed.quarterly_filing.comparative_facts[0].value=7;
const matched=bridge(disputed,"2026-08-01");
assert.equal(matched.conflict,false);
assert.equal(matched.ttm.fcf,16);
assert.equal(matched.derivedFCF,16);
console.log("Dated full-year and trailing statements, Microsoft and Apple bridges, source fidelity and conflict checks passed.");
