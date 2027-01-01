const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {evaluateBrainEvidence:check,brainOutcome:outcome,decisionPercent}=vm.runInNewContext(
  fs.readFileSync("research/brain_decision.js","utf8")+";({evaluateBrainEvidence,brainOutcome,decisionPercent})",
  {$:()=>({addEventListener(){}})});
const date="2026-12-31", snapshot={as_of:date,snapshot_id:"control"};
const price={as_of:"2026-12-30",close:80,adjustment_policy:"raw",source:"Synthetic"};
const row={ticker:"TEST",period_end:"2026-06-30",market_price:price,metrics:{revenue:30,operating_income:10,free_cash_flow:2},
  quarterly_filing:{status:"available",period_end:"2026-09-30",filed:"2026-10-28"},
  trailing:{status:"available",period_end:"2026-09-30",free_cash_flow:2},model:{model_type:"operating_dcf"}};
const inputs={base:100,bear:60,minimumMargin:.2,today:date,thesis:"Control",balanceVerified:true,riskVerified:true,
  citations:["Control"],news:[],newsReviewed:true};
let count=0;
for(const base of [1,10,100,127,5000]) for(let p=1;p<100;p++) for(const offset of [-1,0,1]){
  const close=(base*(100-p)*100+offset)/10000;
  const r=check({...row,market_price:{...price,close}},snapshot,{...inputs,base,bear:0,minimumMargin:p/100});
  assert.equal(r.state,offset>0?"WATCHLIST":"LONG_CANDIDATE");
  assert.equal(r.calculations.maximumEntryPrice,base*(100-p)/100);
  count++;
}
for(const [field,key] of [["market_price","as_of"],["quarterly_filing","period_end"],
  ["quarterly_filing","filed"],["trailing","period_end"]]){
  for(const value of ["2027-01-01","2026-02-30","2026-09-31",undefined,null,["2026-10-28"]]){
    const sample=structuredClone(row);sample[field][key]=value;
    assert.equal(check(sample,snapshot,inputs).state,"INSUFFICIENT_EVIDENCE");count++;
  }
}
const note={review_date:"2026-12-10",evaluation:{facts:[{label:"Dated close",value:70,date:"2026-12-01",
  adjustment_policy:"raw"}],assumptions:{base:100}}};
for(const [as_of,expected] of [[date,"observed"],["2026-12-29","pending"],[undefined,"pending"],["2026-02-30","pending"]]){
  assert.equal(outcome(note,row,{as_of}).status,expected);count++;
}
for(const base of [100,127,12500]) for(let p=1;p<1000;p++){
  const close=base*(1000-p)/1000;
  const minimumMargin=decisionPercent(String(p/10));
  const r=check({...row,market_price:{...price,close}},snapshot,{...inputs,base,bear:0,minimumMargin});
  assert.equal(r.calculations.maximumEntryPrice,close);assert.equal(r.state,"LONG_CANDIDATE");
  count++;
}
assert.equal(decisionPercent("1.76e1"),.176);
for(const s of ["","-1","101","0x17","1e-999","foo"]) assert.ok(Number.isNaN(decisionPercent(s)));
console.log(JSON.stringify({count,failed:0}));
