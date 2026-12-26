"use strict";
const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const source=["valuation","terminal"].map(k=>fs.readFileSync("research/"+k+".js","utf8")).join("\n");
const before="2026-12-25", cik="0000066740", first="2022-02-10", saved=new Map();
const api=vm.runInNewContext(source+";({annualReceipts,filedComparison,filedSheets,statementMix,"+
  "statementMixExport,issuerCashConversion,issuerReturnDrivers,issuerReturnChanges,guardScreenPresentation})",
  {report:{as_of:before,rows:[],sec_issuers:true},TextEncoder,originalScreens:saved});
// 3M 2020 and 2021 10-K, the latter's Note 1 and change in equity table.
// All sources and filing dates are in docs/PENSION_PRESENTATION.md.
const sourceNote="https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm";
const tags={revenue:"Revenues",operating_income:"OperatingIncomeLoss",
  pretax_income:"IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
  tax_expense:"IncomeTaxExpenseBenefit",net_income:"NetIncomeLoss",retained_earnings:"RetainedEarningsAccumulatedDeficit",
  operating_cash:"NetCashProvidedByUsedInOperatingActivities",capex:"PaymentsToAcquirePropertyPlantAndEquipment",
  equity:"StockholdersEquity",assets:"Assets"};
const editions={
  2019:["0001558370-20-000581","2020-02-06"],2020:["0001558370-21-000737","2021-02-04"],
  2021:["0000066740-22-000010","2022-02-09"],2022:["0000066740-23-000014","2023-02-08"],
  2023:["0000066740-24-000016","2024-02-07"]
};
function year(period,edition=period) {
  const [accession,filed]=editions[edition],adjusted=edition>=2021;
  const amounts={
    2019:[32136,6174,...adjusted?[5643,1114,4517,42130]:[5712,1130,4570,42135],7070,1699,10063,44659],
    2020:[32184,7161,...adjusted?[6795,1337,5449,43821]:[6711,1318,5384,43761],8113,1501,12867,47344],
    2021:[35355,7369,7204,1285,5921,45821,7454,1603,15046,47072]
  }[period];
  const h={period_end:period+"-12-31",values:{},evidence:{}};
  for(const [i,key] of Object.keys(tags).entries()) {
    h.values[key]=amounts[i]*1e6;
    h.evidence[key]={tag:tags[key],filed,accession};
    if(key==="pretax_income" && [2019,2023].includes(edition))
      h.evidence[key].tag="IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest";
    if(!["equity","retained_earnings","assets"].includes(key)) h.evidence[key].start=period+"-01-01";
  }
  return h;
}
const read=(history,cutoff=before,id=cik)=>api.annualReceipts({cik:id,history},cutoff);
const line=(data,section,label)=>api.filedComparison(data,0,section).find(x=>x.name===label);
const diff=(data,label)=>line(data,"Income",label).delta;
const ratio=(data,label)=>line(data,"Ratios",label);
test("the comparison follows the dated annual edition and keeps all four original amounts",()=>{
  const history=[year(2021),year(2020),year(2019)],old=structuredClone(history);
  for(const day of [first,before]) {
    const years=read(history,day);
    assert.equal(years[0].presentation.kind,"pension");
    assert.equal(years[0].presentation.source,sourceNote);
    assert.equal(years[1].presentation,undefined);
    for (const [section,label,a,b] of [["Income","pretax income",7204,6711],["Income","tax expense",1285,1318],
        ["Income","net income",5921,5384],["Balance","retained earnings",45821,43761]]) {
      const x=line(years,section,label);
      assert.deepEqual([x.a,x.b,x.delta,x.growth,x.reason],[a*1e6,b*1e6,null,null,"Reporting scope changed"]);
      const sheet=api.filedSheets(years,0,[x],cik,day)[0];
      assert.equal(sheet.headers.at(-1),"Pension accounting");
      assert.deepEqual(Array.from(sheet.rows[0].slice(10)),["2022-02-09","0000066740-22-000010",sourceNote]);
    }
    assert.equal(diff(years,"revenue"),3171e6);
    assert.equal(diff(years,"operating income"),208e6);
    assert.equal(ratio(years,"Free cash flow").delta,-761e6);
    for(const key of ["ROA","ROE"]) {
      const item=ratio(years,key);
      assert.ok(Number.isFinite(item.a) && Number.isFinite(item.b));
      assert.equal(item.delta,null);
    }
    const drivers=api.issuerReturnDrivers(years);
    assert.ok(Number.isFinite(drivers[0].roe));
    assert.equal(api.issuerReturnChanges(drivers)[0].reason,"Pension accounting changed");
    const conversion=api.issuerCashConversion(years)[0].rows;
    assert.equal(conversion.find(x=>x.label==="Cash conversion").change,null);
    assert.equal(conversion.find(x=>x.label==="Free cash flow").change,-761e6);
    const mix=api.statementMix(years,0);
    const rows=api.statementMixExport(mix,cik,day);
    for(const key of ["pretax_income","tax_expense","net_income","retained_earnings"]) {
      const row=rows.find(r=>r[3]===key && r[4]==="2021-12-31");
      assert.ok(Number.isFinite(row[5]));
      assert.equal(row[7],null);
      assert.equal(row.at(-1),sourceNote);
    }
  }
  for(const cutoff of ["2022-02-09","2021-04-28"]) {
    const earlier=read(history,cutoff);
    assert.equal(earlier[0].presentation,undefined);
    assert.ok(!earlier.find(y=>y.period==="2021-12-31")?.lines.some(x=>x.key==="net_income" && x.url));
    assert.equal(earlier.find(y=>y.period==="2020-12-31").lines.find(x=>x.key==="net_income").value,5384e6);
    assert.ok(!JSON.stringify(earlier).includes("000006674022000010"));
  }
  assert.deepEqual(history,old);
});
test("like-for-like comparisons stay eligible, including subsequent adjusted reports",()=>{
  const old=read([year(2020),year(2019)],"2021-02-05");
  assert.equal(diff(old,"net income"),814e6);
  assert.equal(diff(read([year(2020),year(2019,2020)]),"net income"),814e6);
  assert.equal(diff(read([year(2020,2021),year(2019,2021)]),"net income"),932e6);
  for (const current of [2021,2022,2023]) for(const prior of [2021,2022]) {
    const years=read([year(2021,current),year(2020,prior)]);
    assert.equal(years[0].presentation,undefined);
    assert.equal(diff(years,"net income"),472e6);
    assert.equal(diff(years,"pretax income"),current===2023?null:409e6);
    if(current===2023) assert.equal(line(years,"Income","pretax income").reason,"Tag changed");
    assert.equal(diff(years,"tax expense"),-52e6);
    assert.equal(line(years,"Balance","retained earnings").delta,2000e6);
    assert.ok(Math.abs(line(years,"Income","net income").growth-8.662139842172875)<1e-12);
  }
  for (const h of [[year(2020),year(2019,2021)],[year(2020,2021),year(2019)]]) {
    assert.equal(diff(read(h),"net income"),null);
    assert.equal(diff(read(h),"revenue"),48e6);
  }
  assert.equal(diff(read([year(2021),year(2020)],before,"0000789019"),"net income"),537e6);
});
test("wrong amount, date, duration and later amendments cannot supply the adjusted comparison",()=>{
  for (const mutate of [
    h=>h.values.net_income=5384e6,
    h=>h.evidence.net_income.filed="2022-02-08",
    h=>h.evidence.net_income.start="2020-01-02",
    h=>Object.assign(h.evidence.net_income,{form:"10-K/A",accession:"0000066740-22-000100",filed:"2022-04-22"}),
    h=>Object.assign(h.evidence.net_income,{form:"10-K/A",accession:"0000066740-21-000100",filed:"2021-04-22"})
  ]) {
    const old=year(2020,2021);
    mutate(old);
    const data=read([year(2021),old]);
    assert.equal(diff(data,"net income"),null,String(mutate));
  }
});
test("a forged continuing margin does not survive in scores, signals or defaults",()=>{
  const current={filed:"2026-02-03",accession:"0000066740-26-000014"};
  const actual=4629/24948;
  for(const invalid of [null,"selection","components","signals","defaults","stored"]) {
    const picked=context=>invalid===context ? .87123 : actual;
    const row={cik,ticker:"MMM",period_end:"2025-12-31",metrics:{revenue:24948e6,operating_income:4629e6},
      evidence:{revenue:{...current},operating_income:{...current}},selection:{values:{operating_margin:picked("selection")}},
      screens:{quality:{score:58,rank:770,run_id:123,components:{operating_margin:{value:picked("components")}},
        signals:{operating_margin:picked("signals")}}},model:{defaults:{operating_margin:picked("defaults")}}};
    const raw=row.screens,stored=structuredClone(row.screens);
    stored.quality.components.operating_margin.value=picked("stored");
    saved.set(row,stored);
    api.guardScreenPresentation(row,before);
    const disputed=invalid && invalid!=="defaults";
    assert.equal(row.selection.values.operating_margin,disputed?null:actual);
    assert.equal(row.model.defaults.operating_margin,invalid==="defaults"?null:actual);
    assert.equal(row.screens.quality.score,disputed?null:58);
    assert.equal(saved.get(row).quality.rank,disputed?null:770);
    assert.equal(row.screens.quality.run_id,123);
    assert.equal(raw.quality.score,58);
    assert.equal(stored.quality.rank,770);
  }
});
