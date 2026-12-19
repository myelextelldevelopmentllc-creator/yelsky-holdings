const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const test=require("node:test");
const source=["workbench","valuation"].map(x=>fs.readFileSync("research/"+x+".js","utf8")).join("\n");
const {statementFCF,publishedStatementFCF,annualReceipts,annualFactorView,filedComparison,financialSections,
  statementDefaults,modelProjection,interimModelEvidence,periodBridge}=vm.runInNewContext(source+
  ";({statementFCF,publishedStatementFCF,annualReceipts,annualFactorView,filedComparison,financialSections,"+
  "statementDefaults,modelProjection,interimModelEvidence,periodBridge})",{TextEncoder});

function history(year,capex) {
  const values={revenue:100,operating_cash:20,capex,free_cash_flow:20-capex};
  const source={filed:year+"-11-01",accession:"0000000001-"+String(year).slice(2)+"-000001"};
  const evidence=Object.fromEntries(Object.entries({revenue:"Revenues",capex:"PaymentsToAcquirePropertyPlantAndEquipment",
    operating_cash:"NetCashProvidedByUsedInOperatingActivities"}).map(([k,tag])=>[k,{...source,tag}]));
  return {period_end:year+"-09-30",values,evidence};
}
const sample=capex=>{
  const h=history(2025,capex);
  return {cik:"0000000001",period_end:h.period_end,metrics:h.values,history:[h,history(2024,10)],
    model:{defaults:{fcff_to_nopat:1,discount_rate:.08},warnings:[]}};
};
test("cash outlay signs, missing terms and zero",()=>{
  for(const payment of [undefined,null,-1,Infinity,"12",NaN]) assert.equal(statementFCF(100,payment),null);
  assert.equal(statementFCF(10,0),10);
  assert.equal(statementFCF(10,10),0);
  assert.equal(statementFCF(-10,5),-15);
  assert.equal(statementFCF(null,2),null);
  assert.equal(publishedStatementFCF({operating_cash:10,capex:3,free_cash_flow:17}),null);
  assert.equal(publishedStatementFCF({operating_cash:10,capex:3}),null);
});
test("historical display and XLSX inputs preserve signs and withhold unsupported FCF",()=>{
  for (const payment of [-2,0,5,25]) {
    const row=sample(payment);
    const cash=financialSections(row,{},null,"proxy",false,false)[2];
    const last=label=>cash.rows.find(r=>r.cells[0].startsWith(label)).cells.at(-1).v;
    assert.equal(last("Capital expenditure"),payment);
    assert.equal(last("Free cash flow"),payment<0?null:20-payment);
    assert.equal(cash.rows.at(-1).cells[1].v,10);
    assert.equal(row.history[0].values.free_cash_flow,20-payment);
  }
});
test("receipts, ratios, deltas and margins agree",()=>{
  const cutoff="2026-01-01";
  for (const payment of [-2,0,25]) {
    const years=annualReceipts(sample(payment),cutoff);
    const value=payment<0?null:20-payment;
    assert.equal(years[0].calculations[0].value,value);
    assert.equal(filedComparison(years,0,"Ratios")[0].delta,value===null?null:value-10);
    assert.equal(annualFactorView(years,years[0].period,cutoff)[0].fcf,value);
    assert.equal(years[0].lines.find(x=>x.key==="capex").value,payment);
  }
});
test("annual and trailing figures must reconcile independently",()=>{
  const t={status:"available",annual_end:"2025-09-30",period_end:"2025-12-31",
    current_ytd_fcf:12,prior_ytd_fcf:10,operating_cash:23,capex:6,free_cash_flow:17};
  const values=(v,edit={})=>interimModelEvidence({...sample(v),trailing:{...t,...edit}})[0].rows;
  assert.equal(values(5)[1][2].v,17);
  assert.equal(values(-5)[0][2].v,null);
  assert.equal(values(-5)[1][2].v,null);
  for(const edit of [{capex:-1},{current_ytd_fcf:10},{annual_end:"2024-09-30"},{free_cash_flow:15}])
    assert.equal(values(5,edit)[1][2].v,null);
});
test("quarterly residual cannot convert a negative YTD outlay into an acquisition",()=>{
  const row=sample(10);
  const q=row.quarterly_filing={status:"available",form:"10-Q",accession:"0000000001-25-000002",
    filed:"2025-08-01",period_end:"2025-06-30"};
  q.facts=[{key:"capex",unit:"USD",tag:"PaymentsToAcquirePropertyPlantAndEquipment",basis:"year_to_date",
    start:"2024-10-01",end:q.period_end,filed:q.filed,accession:q.accession,value:-2}];
  const read=()=>periodBridge(row,"2026-01-01").lines.find(x=>x.key==="capex");
  assert.equal(read().ytd.value,-2);
  assert.equal(read().derived,null);
  q.facts[0].value=0;
  assert.equal(read().derived,10);
});
test("unsafe defaults stay blank and analyst scenarios stay independent",()=>{
  const row=sample(-1), original=structuredClone(row);
  assert.equal(statementDefaults(row).capex_ratio,null);
  assert.equal(statementDefaults(row).fcff_to_nopat,null);
  assert.equal(statementDefaults(sample(0)).capex_ratio,0);
  assert.equal(statementDefaults(sample(0)).fcff_to_nopat,1);
  assert.deepEqual(row,original);
  const inputs={revenue_growth:0,operating_margin:.2,tax_rate:.25,fcff_to_nopat:null,
    discount_rate:.1,terminal_growth:.02,net_debt:0,shares:0,years:5,ev_ebitda_multiple:10,
    ebitda_margin:.25,da_ratio:.03,capex_ratio:.05,nwc_ratio:.1};
  assert.throws(()=>modelProjection(1000,inputs,"proxy"));
  assert.equal(modelProjection(1000,inputs,"bridge").forecast[0].cash,130);
  assert.equal(inputs.fcff_to_nopat,null);
  assert.equal(modelProjection(1000,{...inputs,fcff_to_nopat:.5},"proxy").forecast[0].cash,75);
});
