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
const sections=vm.runInContext("financialSections(row,a,result,'bridge',false,false)",ctx);
const bridge=sections.find(s=>s.title==='Valuation bridge');
assert.equal(bridge.rows.find(r=>(r.cells||r)[0]==='Equity value scenario').cells[1].v,null);
assert.equal(bridge.rows.find(r=>(r.cells||r)[0]==='Value per share')[1].v,null);
assert.equal(sections[1].rows.at(-1).cells[1].v,null); // No invented balance check.
assert.equal(vm.runInContext("showValue(valueCell(1256332350))",ctx),'1,256.3');
assert.equal(vm.runInContext("showValue(valueCell(.1,'percent'))",ctx),'10.0%');
ctx.sections=sections;
const workbook=vm.runInContext("financialWorkbook(sections,'DEMO <&>','2026-11-16')",ctx);
if(process.argv[2])fs.writeFileSync(process.argv[2],Buffer.from(workbook));
console.log('Explicit FCFF, discounting, missing-input handling, formatting and XLSX construction passed.');
