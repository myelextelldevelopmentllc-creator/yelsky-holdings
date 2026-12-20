const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({TextEncoder});
vm.runInContext(fs.readFileSync('research/workbench.js','utf8')+'\n'+fs.readFileSync('research/valuation.js','utf8'),ctx);
ctx.a={revenue_growth:.05,operating_margin:.2,tax_rate:.25,fcff_to_nopat:1,discount_rate:.1,terminal_growth:.02,net_debt:0,shares:100,years:5,ev_ebitda_multiple:10,ebitda_margin:.25,da_ratio:.03,capex_ratio:.04,nwc_ratio:.1};
const result=vm.runInContext("modelProjection(1000,a,'bridge')",ctx);
assert.ok(Math.abs(result.forecast[0].cash-142)<1e-8); // 157.5 + 31.5 - 42 - 5
assert.ok(Math.abs(result.forecast[0].discounted-142/1.1)<1e-8);
assert.ok(Math.abs(result.enterprise-result.pv-result.terminalPV)<1e-8);
assert.throws(()=>vm.runInContext("modelProjection(1000,{...a,nwc_ratio:null},'bridge')",ctx));
assert.throws(()=>vm.runInContext("modelProjection(1000,{...a,discount_rate:.02},'bridge')",ctx));
ctx.row={ticker:'DEMO',cik:'0000320193',metrics:{revenue:1000},model:{warnings:['Illustrative fixture only']},history:[{period_end:'2025-12-31',values:{revenue:1000,assets:100},evidence:{revenue:{tag:'Revenues',filed:'2026-02-01',accession:'0000320193-26-000026'}}}]};
ctx.result=result;
const sections=vm.runInContext("financialSections(row,a,result,'bridge',false,false,'2026-11-16')",ctx);
const bridge=sections.find(s=>s.title==='Valuation bridge');
assert.equal(bridge.rows.find(r=>(r.cells||r)[0]==='Equity value scenario').cells[1].v,null);
assert.equal(bridge.rows.find(r=>(r.cells||r)[0]==='Value per share')[1].v,null);
assert.equal(sections[1].rows.at(-1).cells[1].v,null); // No invented balance check.
assert.equal(vm.runInContext("showValue(valueCell(1256332350))",ctx),'1,256.3');
assert.equal(vm.runInContext("showValue(valueCell(.1,'percent'))",ctx),'10.0%');
// Equal 3% axes are reached through different arithmetic. A binary
// residual used to produce an enormous value instead of a blank.
for(const mode of ["bridge","proxy"]){
  ctx.mode=mode;
  const grid=vm.runInContext(`(()=>{
    const adjusted={...a,discount_rate:.05};
    const model=modelProjection(row.metrics.revenue,adjusted,mode);
    return financialSections(row,adjusted,model,mode,false,false,"2026-11-16")
      .find(s=>s.title==="Sensitivity");
  })()`,ctx);
  const floorGrid=vm.runInContext(`(()=>{
    const adjusted={...a,discount_rate:.03,terminal_growth:0};
    return financialSections(row,adjusted,modelProjection(row.metrics.revenue,adjusted,mode),mode,false,false,"2026-11-16")
      .find(s=>s.title==="Sensitivity");
  })()`,ctx);
  const exact=vm.runInContext("modelProjection(row.metrics.revenue,{...a,discount_rate:.01,terminal_growth:0},mode).enterprise",ctx);
  assert.ok(Math.abs(floorGrid.rows[0][3].v/exact-1)<1e-12);
  assert.equal(floorGrid.rows[0][5].v,null);
  assert.equal(vm.runInContext(`(()=>{
    const args=Object.freeze({...a,discount_rate:.03-.02,terminal_growth:0});
    return scenarioDCF(1000,args).enterprise===scenarioDCF(1000,{...args,discount_rate:.01}).enterprise;
  })()`,ctx),true);
  for(const rate of [.0099,.01-1e-12,.01-2*Number.EPSILON*.01]){
    ctx.lowRate=rate;
    assert.throws(()=>vm.runInContext("scenarioDCF(1000,{...a,discount_rate:lowRate,terminal_growth:0})",ctx),/Invalid discount rate/);
  }
  assert.equal(grid.rows[0][5].v,null);
  assert.ok(Number.isFinite(grid.rows[0][4].v));
  assert.ok(Number.isFinite(grid.rows[1][5].v));
  assert.throws(()=>vm.runInContext("scenarioDCF(1000,{...a,discount_rate:.05-.02,terminal_growth:.02+.01})",ctx),/discount rate above/);
  assert.ok(Number.isFinite(vm.runInContext("scenarioDCF(1000,{...a,discount_rate:.0301,terminal_growth:.03}).enterprise",ctx)));
}
ctx.sections=sections;
const workbook=vm.runInContext("financialWorkbook(sections,'DEMO <&>','2026-11-16')",ctx);
if(process.argv[2])fs.writeFileSync(process.argv[2],Buffer.from(workbook));
const periods=vm.runInContext("projectTimePeriods(1000,{...a,revenue_growth:0},'2026-11-16','bridge')",ctx);
assert.equal(periods.length,8);
assert.equal(periods[0].endDate,'2026-11-23');
assert.equal(periods[1].endDate,'2026-12-16');
assert.equal(periods[7].endDate,'2036-11-16');
assert.ok(Math.abs(periods[4].revenue-1000)<1e-8);
assert.ok(Math.abs(periods[4].cash-140)<1e-8);
assert.ok(Math.abs(periods[7].revenue-10000)<1e-8);
assert.equal(vm.runInContext("projectTimePeriods(1000,a,'2028-01-31')[1].endDate",ctx),'2028-02-29');
assert.throws(()=>vm.runInContext("projectTimePeriods(1000,a,'2026-02-31')",ctx));
const growing=vm.runInContext("projectTimePeriods(1000,a,'2026-11-16')",ctx);
assert.ok(Math.abs(growing[5].annualRunRate-1000*Math.pow(1.05,3))<1e-8);
assert.ok(growing[4].revenue>1000&&growing[4].revenue<1050);
console.log('Explicit FCFF, discounting, missing-input handling, formatting and XLSX construction passed.');
ctx.operatingRow={category:'operating',model:{model_type:'operating_dcf',defaults:{}}};
const available=vm.runInContext('modelTemplates(operatingRow).filter(t=>t.enabled).map(t=>t.id)',ctx);
assert.deepEqual(Array.from(available),['statements','dcf_proxy','dcf_bridge','multiple','three_statement','comps','scenarios','factors']);
ctx.bankRow={model:{model_type:'residual_income',defaults:{}}};
const bank=vm.runInContext('modelTemplates(bankRow)',ctx);
assert.equal(bank.find(t=>t.id==='residual_income').enabled,true);
assert.equal(bank.find(t=>t.id==='dcf_proxy').enabled,false);
assert.equal(bank.find(t=>t.id==='lbo').enabled,false);

ctx.row.market_price={close:123.45,as_of:'2026-11-13',source:'Massive grouped daily bars',currency:'USD',adjustment_policy:'unadjusted'};
const priced=vm.runInContext("financialSections(row,a,result,'bridge',false,false,'2026-11-16')",ctx);
assert.equal(priced.find(s=>s.title==='Market price').rows[0][1].v,123.45);
ctx.pricedSections=priced;
if(process.argv[2])fs.writeFileSync(process.argv[2]+'.quoted.xlsx',Buffer.from(vm.runInContext("financialWorkbook(pricedSections,'DEMO','2026-11-16')",ctx)));
