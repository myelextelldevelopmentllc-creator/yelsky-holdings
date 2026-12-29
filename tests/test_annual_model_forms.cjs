const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const report={sec_issuers:true,as_of:"2026-12-20"};
const api=vm.createContext({report,TextEncoder});
vm.runInContext(["workbench","valuation","terminal"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n"),api);

function example(form="10-K"){
  const cik="0000000123",period_end="2026-09-30";
  const values={revenue:1000,operating_income:100,net_income:85,operating_cash:92,capex:20,
    equity:90,assets:300,current_assets:180,current_liabilities:90,free_cash_flow:72};
  const evidence={},period_starts={};
  for(const [key,value] of Object.entries(values)){
    if(key==="free_cash_flow") continue;
    evidence[key]={form,tag:api.statementTags()[key][0],value,unit:"USD",currency:"USD",
      cik,accession:"0000000123-26-000022",filed:"2026-11-01",end:period_end,taxonomy:"us-gaap"};
    if(["revenue","operating_income","net_income","operating_cash","capex"].includes(key))
      evidence[key].start=period_starts[key]="2025-10-01";
  }
  const h={cik,period_end,values,evidence,period_starts};
  return {cik,period_end,history:[h],evidence:structuredClone(evidence),
    metrics:structuredClone(values),period_starts,model:{model_type:"operating_dcf",warnings:[],
      defaults:{operating_margin:.1,tax_rate:.2,fcff_to_nopat:.9}}};
}
const read=r=>api.annualReceipts(r,report.as_of)[0];
const revenue=r=>read(r).lines.find(x=>x.key==="revenue").value;
test("consistent original, amendment, and legacy receipts keep their distinct meanings",()=>{
  for(const form of ["10-K","10-K/A"]){
    const r=example(form);
    assert.equal(revenue(r),1000);
    assert.equal(api.modelAnnualCash(r),72);
    assert.equal(api.statementDefaults(r).fcff_to_nopat,.9);
    const h=r.history[0];
    const {accession,tag,filed}=h.evidence.revenue;
    h.evidence.revenue={accession,tag,filed};
    assert.equal(revenue(r),1000);
  }
});
test("explicit form contradictions affect every line of the accession before ratios or export",()=>{
  for(const field of Object.keys(example().evidence)){
    const r=example();
    r.history[0].evidence[field].form="10-K/A";
    const before=JSON.stringify(r);
    const y=read(r);
    assert.equal(y.lines.some(line=>line.url),false,field);
    assert.equal(revenue(r),null);
    assert.equal(api.statementDefaults(r).fcff_to_nopat,null);
    const detail=api.reviewedStatementHistory(r,report.as_of);
    assert.equal(detail[0].values.free_cash_flow,null);
    assert.equal(api.dcfRevenueMatches(r,report.as_of,detail),false);
    const workbook=api.financialSections(r,{},null,"proxy",false,false,report.as_of);
    assert.ok(!JSON.stringify(workbook).includes("0000000123-26-000022-index.htm"));
    assert.equal(JSON.stringify(r),before);
  }
});
test("a different filing stays available and a summary cannot resolve a contradictory history",()=>{
  const r=example();
  r.evidence.operating_income.form="10-K/A";
  const source=r.history[0].evidence;
  source.revenue.accession="0000000123-26-000023";
  assert.equal(revenue(r),1000);
  assert.equal(api.modelAnnualCash(r),null);
  delete r.evidence.operating_income.form;
  assert.equal(api.modelAnnualCash(r),72);
  const other={accession:source.capex.accession,form:"10-K/A",filed:"2026-11-01"};
  r.history[0].other_observations={operating_cash:[other]};
  assert.equal(api.modelAnnualCash(r),null);
  assert.equal(revenue(r),1000);
});
