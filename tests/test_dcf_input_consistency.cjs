"use strict";
const assert=require("node:assert/strict"), test=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const ctx=vm.createContext({TextEncoder, report:{sec_issuers:true,as_of:"2026-11-18"}});
vm.runInContext(["workbench","valuation"].map(file=>fs.readFileSync("research/"+file+".js","utf8")).join("\n"),ctx);
const receipt={tag:"Revenues",filed:"2026-11-01",accession:"0000000123-26-000123"};
const source={cik:"123",period_end:"2026-09-30",metrics:{revenue:1000},history_path:"index-financials/0000000123.json",
  evidence:{revenue:receipt},model:{warnings:[]},history:[{period_end:"2026-09-30",values:{revenue:1000},evidence:{revenue:{...receipt}}}]};
const a={revenue_growth:.06,operating_margin:.23,tax_rate:.2,fcff_to_nopat:.8,discount_rate:.0304,
  terminal_growth:.0301,net_debt:0,shares:100,years:5,ev_ebitda_multiple:10,ebitda_margin:.25};
const project=ctx.modelProjection(1000,a,"proxy");
const sections=row=>ctx.financialSections(row,a,project,"proxy",true,true,ctx.report.as_of);
test("show accurate discount and growth axes including a sub-tenth spread",()=>{
  const grid=sections(source).find(x=>x.title==="Sensitivity");
  assert.equal(ctx.showValue(grid.headers[3]),"3.01%");
  assert.equal(ctx.showValue(grid.rows[2][0]),"3.04%");
  assert.equal(grid.rows[2][3].v,project.enterprise);
  assert.equal(grid.rows[2][4].v,null);
  assert.equal(ctx.showValue(ctx.modelRate(.03000001)),"3.000001%");
  assert.equal(ctx.showValue(ctx.valueCell(.1,"percent")),"10.0%");
});
test("summary and latest independent annual receipt must agree before DCF",()=>{
  assert.ok(sections(source).some(x=>x.title==="DCF forecast"));
  for (const change of [
    r=>r.metrics.revenue*=2,r=>r.history[0].values.revenue--,r=>r.history=[],
    r=>delete r.history,r=>delete r.evidence,r=>r.history.push({...r.history[0]}),
    r=>r.period_end="2025-09-30",r=>r.history[0].evidence.revenue.filed="2026-11-18",
    ...Object.entries({filed:"2026-11-03",accession:"0000000123-26-000124",tag:"SalesRevenueNet",
      cik:"124",unit:"EUR",currency:"EUR",taxonomy:"ifrs-full",value:1001}).map(([k,v])=>r=>r.evidence.revenue[k]=v)
  ]){
    const r=structuredClone(source);
    change(r);
    const names=sections(r).map(s=>s.title);
    assert.ok(names.includes("Income statement"));
    for (const key of ["DCF forecast","Valuation bridge","Sensitivity","Time-period projections"])
      assert.ok(!names.includes(key),String(change)+" leaked "+key);
  }
});
test("removing the history reference cannot make a chunk summary self-verifying",()=>{
  ctx.report.row_chunks=["chunk-0000.json"];
  const row=structuredClone(source);
  delete row.history;
  delete row.history_path;
  assert.ok(!sections(row).some(s=>s.title==="DCF forecast"));
  assert.match(sections(row)[0].note,/Embedded summary only/);
  assert.ok(sections(row).at(-1).rows.some(r=>r[0]==="Coverage"));
  ctx.report.row_chunks=[];
  assert.ok(sections(row).some(s=>s.title==="DCF forecast"));
});
test("a spread hidden at the display precision cannot support a terminal value",()=>{
  for(const mode of ["proxy","bridge"]){
    const input={...a,discount_rate:3.00000000001/100,terminal_growth:.03,da_ratio:.03,capex_ratio:.05,nwc_ratio:.13};
    assert.throws(()=>ctx.modelProjection(1000,input,mode),/display precision/);
    assert.ok(Number.isFinite(ctx.modelProjection(1000,{...input,discount_rate:3.000001/100},mode).enterprise));
  }
});

function cashIssuer(){
  const row=structuredClone(source);
  const h=row.history[0];
  const values={revenue:1000,operating_income:100,operating_cash:92,capex:20,free_cash_flow:72};
  const keys=["revenue","operating_income","operating_cash","capex"];
  h.values=values;
  h.evidence=Object.fromEntries(keys.map(k=>[k,{...receipt,tag:ctx.statementTags()[k][0],
    start:"2025-10-01",end:h.period_end,value:values[k],cik:row.cik,
    unit:"USD",currency:"USD",taxonomy:"us-gaap",form:"10-K"}]));
  h.period_starts=Object.fromEntries(keys.map(k=>[k,"2025-10-01"]));
  row.period_starts={...h.period_starts};
  row.evidence=structuredClone(h.evidence);
  row.metrics={...values};
  row.model.defaults={operating_margin:.1,tax_rate:.2,fcff_to_nopat:.9};
  return row;
}
test("cash conversion is a reconciled default, not a trusted number in a model payload",()=>{
  const proxy=r=>ctx.statementDefaults(r).fcff_to_nopat;
  assert.equal(proxy(cashIssuer()),.9);
  for(const change of [
    r=>delete r.history,
    r=>delete r.evidence.capex,
    r=>delete r.history[0].evidence.operating_cash,
    r=>r.history[0].evidence.capex.accession="0000000123-26-000124",
    r=>r.evidence.operating_cash.filed="2026-11-02",
    r=>r.history[0].evidence.operating_income.unit="EUR",
    r=>r.model.defaults.fcff_to_nopat=.95,
    r=>r.model.defaults.tax_rate=null,
    r=>r.model.defaults.operating_margin=.2,
    r=>r.metrics.free_cash_flow=71,
    r=>r.history[0].values.free_cash_flow=71,
    r=>r.history[0].annual_exclusions={free_cash_flow:"different_receipts"},
    r=>r.history[0].period_starts.capex="2026-01-01",
    r=>{for(const packet of [r,r.history[0]]){
      packet.evidence.capex.start=packet.period_starts.capex="2025-10-02";
    }},
    r=>{for(const packet of [r,r.history[0]]){
      delete packet.period_starts;
      for(const [k,e] of Object.entries(packet.evidence))packet.evidence[k]={tag:e.tag,accession:e.accession,filed:e.filed};
    }}
  ]){
    const row=cashIssuer();
    change(row);
    assert.equal(proxy(row),null,String(change));
  }
  const zero=cashIssuer();
  for(const x of [zero,zero.history[0]]){
    const v=x.values||x.metrics;
    v.operating_cash=x.evidence.operating_cash.value=20;
    v.free_cash_flow=0;
  }
  zero.model.defaults.fcff_to_nopat=0;
  assert.equal(proxy(zero),0);
});
test("a damaged cash receipt cannot survive in the KPI, statements or bridge default",()=>{
  const read=r=>ctx.financialSections(r,{},null,"proxy",false,false,ctx.report.as_of);
  const valid=cashIssuer();
  assert.equal(ctx.modelAnnualCash(valid),72);
  assert.equal(ctx.statementDefaults(valid).capex_ratio,.02);
  for (const change of [
    r=>r.history[0].evidence.capex.start="2025-10-02",
    r=>r.history[0].values.free_cash_flow=73,
    r=>r.metrics.capex=r.evidence.capex.value=19,
    r=>r.period_starts.operating_cash="2026-01-01",
    r=>r.history[0].evidence.operating_cash.filed="2026-11-04",
    r=>delete r.evidence.operating_cash.start,
    r=>delete r.history
  ]) {
    const r=cashIssuer();
    change(r);
    assert.equal(ctx.modelAnnualCash(r),null,String(change));
    assert.equal(ctx.statementDefaults(r).capex_ratio,null);
    assert.equal(ctx.reviewedStatementHistory(r,ctx.report.as_of).at(-1).values.free_cash_flow,null);
    assert.equal(ctx.interimModelEvidence(r)[0].rows[0][2].v,null);
    const fcf=read(r).flatMap(s=>s.rows).find(entry=>entry.cells?.[0].startsWith("Free cash flow (CFO"));
    assert.equal(fcf.cells[1].v,null);
  }
});
test("prior-year model cash uses a single annual filing and starts after the preceding year",()=>{
  const row=cashIssuer();
  for (const y of [2025,2024]) {
    const h=structuredClone(row.history[0]);
    h.period_end=y+"-09-30";
    for (const [key,e] of Object.entries(h.evidence)) {
      e.end=h.period_end;
      e.start=h.period_starts[key]=(y-1)+"-10-01";
      e.filed=y+"-11-01";
      e.accession="0000000123-"+String(y).slice(-2)+"-000456";
    }
    row.history.push(h);
  }
  const read=()=>ctx.reviewedStatementHistory(row,ctx.report.as_of).at(-2).values.free_cash_flow;
  const prior=row.history[1];
  assert.equal(read(),72);
  prior.evidence.capex.form="10-K/A";
  assert.equal(read(),null);
  prior.evidence.capex.form="10-K";
  for (const key of ["operating_cash","capex"]) prior.evidence[key].start=prior.period_starts[key]="2024-10-02";
  assert.equal(read(),null);
  assert.equal(ctx.modelAnnualCash(row),72);
});
test("a missing detail cannot turn an issuer model into a stand-alone historical cash receipt",()=>{
  const r=cashIssuer();
  delete r.history;
  assert.equal(ctx.interimModelEvidence(r)[0].rows[0][2].v,null);
  delete r.metrics.revenue;
  assert.equal(ctx.interimModelEvidence(r)[0].rows[0][2].v,null);
  assert.equal(ctx.statementDefaults(r).fcff_to_nopat,null);
  delete r.model;
  assert.equal(ctx.interimModelEvidence(r)[0].rows[0][2].v,72);
});
test("cash-only annual disclosures still require an eligible annual receipt",()=>{
  const annual=r=>ctx.interimModelEvidence(r)[0].rows[0][2].v;
  const source=cashIssuer();
  delete source.model;
  delete source.history;
  delete source.metrics.revenue;
  assert.equal(annual(source),72);
  for(const edit of [
    r=>r.evidence.capex.filed=ctx.report.as_of,
    r=>r.evidence.capex.accession="wrong",
    r=>r.evidence.capex.form="10-K/A",
    r=>r.evidence.capex.start="2026-01-01",
    r=>r.evidence.capex.start=r.period_starts.capex="2025-10-02",
    r=>r.evidence.capex.unit="EUR",
    r=>r.metrics.capex=17,
    r=>r.evidence.operating_cash.cik="124",
    r=>delete r.evidence.operating_cash
  ]){
    const row=structuredClone(source);
    edit(row);
    assert.equal(annual(row),null,String(edit));
  }
});
