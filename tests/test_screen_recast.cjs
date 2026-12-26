"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),test=require("node:test"),vm=require("node:vm");
const code=["workbench","valuation","funnel","scan","terminal","fmp_research"].map(k=>
  fs.readFileSync("research/"+k+".js","utf8")).join("\n");
const before="2026-12-25", cik="0000066740", saved=new Map();
const core=vm.runInNewContext(code+";({guardScreenPresentation,annualPresentationColumns,"+
  "mixedAnnualScope,localScan,indicatorPass})",{report:{sec_issuers:4464,as_of:before,rows:[]},
  $:()=>({addEventListener(){}}),TextEncoder,originalScreens:saved});
const spec=core.annualPresentationColumns(cik);
const current={filed:"2026-02-03",accession:"0000066740-26-000014"};
const first={filed:"2024-02-07",accession:"0000066740-24-000016"};
const recast={filed:"2025-02-05",accession:"0000066740-25-000006"};
const g=24948/24575-1, g3=(24948/26161)**(365.25/1096)-1;
const m=4629/24948,delta=m-4822/24575;
function row() {
  const r={ticker:"MMM",cik,period_end:"2025-12-31",metrics:{revenue:24948e6,operating_income:4629e6},
    evidence:{revenue:{...current},operating_income:{...current}},
    selection:{values:{operating_margin:m,operating_margin_change:delta,revenue_cagr_3y:g3,
      revenue_cagr_5y:-.049666334103652954,revenue_growth_consistency:.4},notes:{existing:"Prior evidence"}},
    screens:{quality:{score:41.39,rank:680,run_id:99,components:{
      operating_margin_stability:{value:-.24982423192617467,percentile:26.08},cash_conversion:{value:.71}}},
      growth:{score:41.57,rank:1337,components:{revenue_cagr_3y:{value:g3}},signals:{revenue_growth:g}},
      event_driven:{score:14.9,rank:12}},
    model:{defaults:{revenue_growth:g}}};
  saved.set(r,structuredClone(r.screens));
  return r;
}
function scan(r,strategy,weights,indicators) {
  return core.localScan([r],{strategy,weights,indicators,minScore:0,limit:5},{min_weight_coverage:.6,weights:{operating_margin_stability:1}});
}
test("2025 continuing sales exclude five years, preserve three, and remove both screens' incompatible evidence",()=>{
  const r=row(), raw=r.screens, original=saved.get(r), selected=r.selection;
  assert.equal(scan(r,"quality",{operating_margin_stability:1}).matches[0].score,26.08);
  core.guardScreenPresentation(r,before);
  const values=r.selection.values;
  assert.equal(values.revenue_growth_consistency,null);
  assert.equal(values.revenue_cagr_5y,null);
  for (const [key,n] of Object.entries({operating_margin:m,operating_margin_change:delta,revenue_cagr_3y:g3}))
    assert.equal(values[key],n);
  assert.equal(r.model.defaults.revenue_growth,g);
  assert.equal(r.selection.notes.existing,"Prior evidence");
  assert.match(r.selection.notes.statement_scope,/2025-02-05/);
  for (const view of [r.screens,saved.get(r)]) {
    assert.equal(view.quality.score,null);
    assert.equal(view.quality.rank,null);
    assert.equal(view.quality.reason,"changed_statement_scope");
    assert.equal(view.quality.run_id,99);
    assert.ok(!("operating_margin_stability" in view.quality.components));
    assert.equal(view.quality.components.cash_conversion.value,.71);
    assert.equal(view.growth.score,41.57);
    assert.equal(view.event_driven.score,14.9);
  }
  assert.equal(raw.quality.score,41.39);
  assert.equal(original.quality.score,41.39);
  assert.equal(selected.values.revenue_growth_consistency,.4);
  assert.equal(scan(r,"quality",{operating_margin_stability:1}).totalMatches,0);
  assert.equal(scan(r,"growth",null,{revenue_cagr_5y:-.05}).rejections.missing_revenue_cagr_5y,1);
  assert.equal(scan(r,"growth",null,{revenue_growth_consistency:.4}).rejections.missing_revenue_growth_consistency,1);
  assert.equal(scan(r,"growth",null,{revenue_cagr_3y:-.02}).totalMatches,1);
  const checked=JSON.stringify(r);
  core.guardScreenPresentation(r,before);
  assert.equal(JSON.stringify(r),checked);
});
test("the rule is driven by issuer and filed date, never the ticker",()=>{
  for (const [id,day] of [["0000789019",before],[cik,"2025-02-05"],[null,before]]) {
    const r=row();r.cik=id;
    const copy=JSON.stringify(r);core.guardScreenPresentation(r,day);assert.equal(JSON.stringify(r),copy);
  }
  const r=row();r.ticker="OTHER";
  core.guardScreenPresentation(r,before);
  assert.equal(r.screens.quality.score,null);
});
test("a confirmed pre-change statement remains on the original basis",()=>{
  const r=row();
  Object.assign(r,{period_end:"2023-12-31",metrics:{revenue:32681e6,operating_income:-9128e6},
    evidence:{revenue:{...first},operating_income:{...first}}});
  const copy=JSON.stringify(r);
  core.guardScreenPresentation(r,before);
  assert.equal(JSON.stringify(r),copy);
});
test("future, mismatched and unknown receipts cannot support a continuing comparison",()=>{
  const malformed=["constructor","__proto__",new Array(current.accession),{toString:"bad"}]
    .map(accession=>({...current,accession}));
  for(const fault of [...malformed,{...current,filed:before},{...first},{...current,form:"10-K/A"},
                      {...current,accession:"0000066740-26-111111"},null]) {
    const r=row();r.evidence.revenue=fault;core.guardScreenPresentation(r,before);
    assert.equal(r.selection.values.revenue_cagr_3y,null);
    assert.equal(r.model.defaults.revenue_growth,null);
    assert.equal(r.screens.growth.score,null);
    assert.equal(r.selection.values.operating_margin_change,null);
  }
  const r=row();r.selection.values.revenue_cagr_3y+=.1;
  core.guardScreenPresentation(r,before);
  assert.equal(r.selection.values.revenue_cagr_3y,null);
  assert.equal(r.selection.values.operating_margin_change,delta);
});
test("an earlier unrecognized amendment cannot undo the disclosed mixed reporting scope",()=>{
  for(const [year,amount] of [[2022,26161],[2023,24610],[2024,24575]]) {
    const period=year+"-12-31";
    const item={...recast,key:"revenue",value:amount*1e6};
    assert.equal(core.mixedAnnualScope(spec,period,item,before).reason,"Continuing and consolidated operations");
    for (const day of ["2025-02-04","2025-02-05","2025-02-06"]) {
      const foreign={...item,accession:"0000066740-25-100000",form:"10-K/A",filed:day};
      assert.equal(core.mixedAnnualScope(spec,period,foreign,before).reason,"Unverified reporting scope");
      assert.equal(core.mixedAnnualScope(spec,period,foreign,"2025-02-05"),null);
    }
  }
  assert.equal(core.mixedAnnualScope(spec,"2022-12-31",{...first,key:"revenue",value:34229e6},before),null);
});
