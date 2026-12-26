const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const code=["valuation","terminal","funnel"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const report={as_of:"2026-10-29",sec_issuers:1};
const {model,guard,pass}=vm.runInNewContext(code+";({model:interimModelEvidence,guard:guardAnnualCash,pass:indicatorPass})",{report,TextEncoder});
const cik="0000789019", accession="0001193125-26-436133", filed="2026-10-28", end="2026-09-30";
const index="https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/"+accession+"-index.htm";
function row(){
  return {cik,ticker:"MSFT",exchange:"Nasdaq",metrics:{},quarterly_filing:{
    status:"available",period_end:end,form:"10-Q",accession,filed,source_url:index,
    facts:[{accession,filed,end,start:"2026-07-01",basis:"three_months",key:"capex",
      tag:"PaymentsToAcquirePropertyPlantAndEquipment",value:39367000000,unit:"USD"},
    {accession,filed,end:"2026-10-22",basis:"point_in_time",key:"shares_outstanding",
      tag:"EntityCommonStockSharesOutstanding",value:7426194552,unit:"shares",taxonomy:"dei"}]}};
}
const selected=x=>model(x)[1]?.rows || [];
test("Models keeps the dated cover count and quarterly cash receipt independent of annual history",()=>{
  const x=row(), before=JSON.stringify(x);
  const result=selected(x);
  assert.equal(result[0][3].v,39367000000);
  assert.equal(result[1][3].v,7426194552);
  assert.equal(result[1][2],"2026-10-22");
  assert.deepEqual(Array.from(result[1].slice(-3)),[filed,accession,index]);
  assert.equal(JSON.stringify(x),before);
  for(const patch of [{cik:320193},{ticker:"AAPL"},{source_url:index.replace("789019","320193")},
    {source_url:"https://example.org/"},{form:"10-K"},{period_end:"2026-09-31"},
    {filed:"2026-10-29"},{accession:"0000000000-26-000000"},{facts:null},{facts:[null]}]){
    const y=row();Object.assign(y.quarterly_filing,patch);
    assert.equal(selected(y).length,0,JSON.stringify(patch));
  }
  report.as_of="2026-10-28";
  try {assert.equal(selected(x).length,0);} finally {report.as_of="2026-10-29";}
});
test("Models rejects mismatched statement lines and ambiguous bases without discarding unrelated facts",()=>{
  for(const patch of [{cik:0},{form:"10-Q/A"},{ticker:"AAPL"},{exchange:"NYSE"},{accession:accession.replace("133","131")},
    {filed:"2026-10-27"},{currency:"GBP"},{unit:"shares"},{taxonomy:"ifrs-full"},{tag:"Revenues"},
    {value:"0"},{start:"2026-06-31"},{start:"2026-01-31",basis:"year_to_date"},{end:"2026-09-29"},
    {basis:"full_year"},{basis:"point_in_time",start:null},{period_end:"2026-06-30"}]){
    const x=row();Object.assign(x.quarterly_filing.facts[0],patch);
    const lines=selected(x);
    assert.equal(lines.length,1,JSON.stringify(patch));assert.equal(lines[0][3].fmt,"shares");
  }
  const x=row(), facts=x.quarterly_filing.facts;
  facts.push({...facts[1],value:1});
  assert.equal(selected(x).length,1);
  for(const patch of [{start:end},{end:"2026-09-01"},{end:"2026-10-29"},{value:1.5},{value:-1},
    {tag:"WeightedAverageNumberOfDilutedSharesOutstanding"},{unit:"USD"},{taxonomy:"us-gaap"}]){
    const y=row();Object.assign(y.quarterly_filing.facts[1],patch);
    assert.equal(selected(y).length,1,JSON.stringify(patch));
  }
});
test("incompatible annual receipts remove margin inputs from filters and new scenarios, preserving saved results",()=>{
  const annual={filed:"2026-07-29",accession:"0001193125-26-323660"};
  const selection={values:{operating_margin:.2,operating_margin_change:.02,roic:.1}};
  const screen={rank:10,score:74,signals:{operating_margin:.2,operating_margin_stability:-.05,other:8},
    components:{operating_margin:100,other:50}};
  for(const invalid of [true,false]){
    const x={cik,period_end:"2026-06-30",metrics:{revenue:100,operating_income:20},
      evidence:{revenue:{...annual,tag:"Revenues"},operating_income:{...annual,tag:"OperatingIncomeLoss"}},
      period_starts:{revenue:"2025-07-01",operating_income:invalid?"2025-07-02":"2025-07-01"},
      selection,screens:{quality:screen}};
    guard(x);guard(x);
    assert.equal(pass(x,{operating_margin:.1}).pass,!invalid);
    assert.equal(x.selection.values.operating_margin_change,invalid?null:.02);
    assert.equal(x.selection.values.roic,.1);
    assert.equal(x.screens.quality.signals.operating_margin_stability,invalid?null:-.05);
    assert.equal(x.screens.quality.components.operating_margin,invalid?undefined:100);
    assert.equal(x.screens.quality.components.other,50);
    assert.equal(x.screens.quality.rank,10);assert.equal(x.screens.quality.score,74);
    assert.equal(screen.components.operating_margin,100);assert.equal(selection.values.operating_margin,.2);
  }
});
test("off-period balances and unusual durations stay dated and separate from current model inputs",()=>{
  const review=vm.runInNewContext(code+";modelFiling",{report,TextEncoder});
  const x=row(), q=x.quarterly_filing;
  const balance={key:"assets",tag:"Assets",basis:"point_in_time",unit:"USD",filed,accession,value:12,end:"2025-12-31"};
  const stub={...q.facts[0],basis:"year_to_date",start:"2026-01-28"};
  q.other_observations=[balance,stub];
  assert.deepEqual(Array.from(review(x).other_observations),[balance,stub]);
  assert.equal(review(x).facts.length,2);
  assert.equal(review(x).excluded_count,0);
  for(const patch of [{unit:"shares"},{cik:320193},{end:"2026-10-01"},{tag:"Cash"}]){
    q.other_observations=[{...balance,...patch}];
    assert.equal(review(x).other_observations.length,0);
    assert.equal(review(x).excluded_count,1);
  }
  q.other_observations=[{...q.facts[0],value:2}];
  assert.equal(review(x).facts.length,1);
  assert.equal(review(x).other_observations.length,0);
  assert.equal(review(x).excluded_count,2);
  q.other_observations=[];
  q.facts.push(stub,balance);
  assert.equal(review(x).other_observations.length,2);
  assert.equal(selected(x).length,2);
});
