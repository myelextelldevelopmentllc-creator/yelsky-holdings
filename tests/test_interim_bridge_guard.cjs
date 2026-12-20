const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const bridge=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";periodBridge");
const cik="0000789019",cutoff="2026-10-29", cash="operating_cash", pay="capex";
const tags=["NetCashProvidedByUsedInOperatingActivities","PaymentsToAcquirePropertyPlantAndEquipment"];
const fy={accession:"0001193125-26-323660",filed:"2026-07-29"};
const q={accession:"0001193125-26-436133",filed:"2026-10-28"};
const base={cik,history:[{period_end:"2026-06-30",period_starts:{operating_cash:"2025-07-01",capex:"2025-07-01"},
  values:{operating_cash:182935,capex:115948},evidence:{operating_cash:{...fy,tag:tags[0]},capex:{...fy,tag:tags[1]}}},
  {period_end:"2025-06-30",values:{},evidence:{}}],
  quarterly_filing:{...q,form:"10-Q",status:"available",period_end:"2026-09-30",cik,
    facts:tags.map((tag,i)=>({...q,tag,key:i?pay:cash,value:i?39367:58000,start:"2026-07-01",
      end:"2026-09-30",basis:"three_months",unit:"USD"}))},
  trailing:{status:"available",period_end:"2026-09-30",annual_end:"2026-06-30",comparable_end:"2025-09-30",
    operating_cash:195878,capex:135921,free_cash_flow:59957,current_ytd_fcf:18633,prior_ytd_fcf:25663,
    evidence:{current:tags.map(tag=>({...q,tag})),prior:tags.map(tag=>({...q,tag}))}}};
const check=edit=>{
  const row=JSON.parse(JSON.stringify(base));
  edit(row.history[0],row.trailing.evidence,row.quarterly_filing,row.trailing);
  return bridge(row,cutoff).ttm;
};
assert.equal(check(()=>{}).fcf,59957);
assert.equal(check((a,e)=>e.prior.forEach(r=>Object.assign(r,{unit:"USD",cik,start:"2025-07-01",end:"2025-09-30"}))).fcf,59957);
for(const edit of [
  a=>a.evidence.capex.accession="0001193125-26-323661",
  a=>a.period_starts.capex="2025-07-02",
  a=>a.period_starts.operating_cash=a.period_starts.capex="2025-07-02",
  (a,e)=>e.prior[0].filed="2026-10-27",
  (a,e)=>e.prior[0].accession="0001193125-26-436134",
  (a,e)=>e.prior.forEach(r=>r.filed="2026-10-27"),
  (a,e,q)=>q.facts[0].start="2026-07-02",
  (a,e,q,t)=>t.cik="0000320193",
  ...["current","prior"].flatMap(role=>[{unit:"shares"},{currency:"EUR"},{taxonomy:"ifrs-full"},{cik:"0000320193"},
    {end:"2025-09-29"},{start:"2025-07-03"},{form:"10-K"}].map(p=>(a,e)=>Object.assign(e[role][0],p)))
]) assert.equal(check(edit),null,String(edit));
const q3={cik:"0000320193",quarterly_filing:{status:"available",form:"10-Q",period_end:"2026-06-27",
  filed:"2026-07-31",accession:"0000320193-26-000020",facts:[]},
  history:[{period_end:"2026-09-26",period_starts:{},values:{},evidence:{}},{period_end:"2025-09-27",values:{},evidence:{}}]};
for(const [key,tag,value,ytd] of [["revenue","Revenues",478834,364357],["capex",tags[1],9041,6799]]){
  const year=q3.history[0];
  year.values[key]=value;
  year.evidence[key]={tag,accession:"0000320193-26-000026",filed:"2026-11-03"};
  q3.quarterly_filing.facts.push({key,tag,value:ytd,unit:"USD",basis:"year_to_date",start:"2025-09-28",
    end:"2026-06-27",filed:"2026-07-31",accession:"0000320193-26-000020"});
  const residual=()=>bridge(q3,"2026-11-04").lines.find(r=>r.key===key).derived;
  assert.equal(residual(),value-ytd);
  year.period_starts[key]="2025-09-30";
  assert.equal(residual(),null);
  year.period_starts[key]="2025-09-28";
  assert.equal(residual(),value-ytd);
}
console.log("Quarter residual and trailing cash receipts, mixed durations, filing conflicts and issuer boundaries passed");
