"use strict";
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict"), test=require("node:test");
const code=["workbench","valuation","scan","terminal","fmp_research"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const cik="0000019584", before="2026-12-25", report={sec_issuers:4464,as_of:before,snapshot_id:"test",rows:[]};
const row={cik,ticker:"CHE",history_path:"index-financials/"+cik+".json"};
const api=vm.runInNewContext(code+";({issuerRevenueEligible,issuerAccounts,issuerRevenueCSV,reviewedIssuerRevenue,"+
  "annualFactorView,guardIssuerRevenue,publishedAnnualFacts,publishedRatios,terminalAnnualHistory,verifiedAnnualHistory,"+
  "reviewedStatementHistory,statementDefaults,filedComparison})",
  {report,TextEncoder,$:()=>({addEventListener(){}}),fetch:async()=>({ok:true,json:async()=>packet()})});
const segment="RevenueFromContractWithCustomerExcludingAssessedTax";
// December 25 archive. USD thousands. R2 total, VITAS, operating income, operating cash, PP&E.
const archive=[
  [2529978,1630101,338246,388272,62795],
  [2431287,1530978,366493,417497,49531],
  [2264417,1315065,340569,330299,56854],
  [2134963,1201564,343496,309886,57325],
  [2139261,1261246,343038,308597,58675],
  [2079583,1334667,389680,489289,58831]
];
const editions=[
  ["2026-02-27","0001562762-26-000020","09:36:24"],
  ["2025-02-28","0001562762-25-000038","09:01:12"],
  ["2024-02-29","0001562762-24-000045","09:41:07"],
  ["2023-02-27","0001562762-23-000057","10:14:48"]
];
function packet(consolidated=false) {
  return {cik,as_of:before,snapshot_id:report.snapshot_id,history:archive.map(([total,vitas,op,cash,capex],i)=>{
    const whole=!i || consolidated;
    const proof=(tag,n=Math.max(0,i-2))=>({tag,filed:editions[n][0],accession:editions[n][1]});
    return {period_end:(2025-i)+"-12-31",values:{revenue:(whole?total:vitas)*1000,operating_income:op*1000,
        operating_cash:cash*1000,capex:capex*1000,free_cash_flow:(cash-capex)*1000},
      evidence:{revenue:whole?proof("Revenues"):proof(segment,Math.max(1,i-2)),
        operating_income:proof("OperatingIncomeLoss"),operating_cash:proof("NetCashProvidedByUsedInOperatingActivities"),
        capex:proof("PaymentsToAcquirePropertyPlantAndEquipment")}};
  })};
}
const values=(list,key)=>Array.from(list,r=>r[key]);
const near=(a,b)=>assert.ok(Number.isFinite(a) && Math.abs(a-b)<1e-10,a+" vs "+b);
function boundPacket(consolidated) {
  const p=packet(consolidated);
  for (const year of p.history) {
    const start=year.period_end.slice(0,4)+"-01-01";
    year.period_starts={};
    for (const [key,receipt] of Object.entries(year.evidence)) {
      year.period_starts[key]=start;
      Object.assign(receipt,{cik,form:"10-K",start,end:year.period_end,currency:"USD",unit:"USD",
        value:year.values[key],taxonomy:"us-gaap"});
    }
  }
  return p;
}
test("segment receipts do not enter issuer accounts, factors, GP or published revision comparisons",async()=>{
  const p=packet(),original=JSON.stringify(p);
  const a=api.issuerAccounts(row,p,before);
  const factors=api.annualFactorView(a.years,before,before);
  const chart=api.terminalAnnualHistory(p.history,cik);
  const facts=api.publishedAnnualFacts(p.history,cik,before);
  assert.equal(a.issuerRevenue.length,6);
  assert.deepEqual(values(a.issuerRevenue,"scope"),["Consolidated",...Array(5).fill("VITAS only")]);
  assert.equal(factors.length,6);
  near(factors[0].margin,338246/2529978*100);
  near(factors[0].fcf,(388272-62795)/2529978*100);
  for (const [i,h] of p.history.entries()) {
    assert.equal(factors[i].growth,null);
    if (i) {
      assert.equal(factors[i].margin,null);
      assert.equal(factors[i].fcf,null);
    }
    assert.equal(chart[i].values.revenue,i?null:2529978000);
    assert.equal(chart[i].values.operating_income,h.values.operating_income);
    assert.equal(facts.has(h.period_end+"/revenue"),!i);
    assert.equal(facts.get(h.period_end+"/operating_cash").value,h.values.operating_cash);
  }
  const safe=await api.verifiedAnnualHistory(row);
  assert.equal(safe.history[1].annual_exclusions.revenue,"segment_only");
  assert.equal(safe.history[1].values.revenue,null);
  assert.deepEqual(api.issuerAccounts(row,safe,before).issuerRevenue,a.issuerRevenue);
  assert.equal(JSON.stringify(p),original);
});
test("fresh issuer totals retain genuine margins and annual changes, including the 2021 sign",()=>{
  const p=packet(true);
  const a=api.issuerAccounts(row,p,before);
  const factors=api.annualFactorView(a.years,before,before);
  for (const [i,f] of factors.entries()) {
    const [total,,income,cash,payments]=archive[i];
    assert.equal(a.issuerRevenue[i].scope,"Consolidated");
    near(f.margin,income/total*100);
    near(f.fcf,(cash-payments)/total*100);
    if (i<5) near(f.growth,(total/archive[i+1][0]-1)*100);
    else assert.equal(f.growth,null);
  }
  assert.ok(factors[4].growth>2.86 && factors[4].growth<2.87);
  assert.ok(factors[0].growth>4.05 && factors[0].growth<4.06);
});
test("bound packets use one eligible denominator across revision, model and filing views",()=>{
  for (const whole of [true,false]) {
    const p=boundPacket(whole);
    const years=api.issuerAccounts(row,p,before).years;
    const factors=api.annualFactorView(years,before,before);
    const ratios=api.publishedRatios(api.publishedAnnualFacts(p.history,cik,before));
    const model=summary(whole);
    model.history=p.history;
    model.model.warnings=[];
    const trend=api.reviewedStatementHistory(model,before);
    assert.equal(api.statementDefaults(model).revenue_growth,whole?2529978/2431287-1:null);
    assert.equal(trend.at(-1).values.revenue,2529978000);
    assert.equal(trend.at(-2).values.revenue,whole?2431287000:undefined);
    for(const [i,f] of factors.entries()) {
      const margin=ratios.get(f.period+"/Operating margin"),growth=ratios.get(f.period+"/Revenue growth");
      if (whole || !i) near(margin.value,f.margin);
      else assert.equal(margin,undefined);
      if (i===5) {
        assert.equal(growth,undefined);
        assert.equal(api.filedComparison(years,i,"Income"),null);
        continue;
      }
      const comparison=api.filedComparison(years,i,"Income").find(x=>x.name==="revenue");
      if (whole) {
        near(growth.value,f.growth);
        near(comparison.growth,f.growth);
      } else {
        assert.equal(growth,undefined);
        assert.equal(comparison.delta,null);
        assert.equal(comparison.growth,null);
      }
    }
  }
});
test("the archive and CSV use only the retained edition available before the cutoff",()=>{
  const p=packet();
  for (const [day,count] of [["2023-02-27",0],["2023-02-28",1],["2024-02-29",1],["2024-03-01",2],
    ["2025-02-28",2],["2025-03-01",5],["2026-02-27",5],["2026-02-28",6]]) {
    const list=api.issuerAccounts(row,p,day).issuerRevenue;
    assert.equal(list.length,count);
    const full=api.reviewedIssuerRevenue(cik,p.history,before);
    const csv=api.issuerRevenueCSV(full,day).slice(1);
    assert.equal(csv.length,count);
    for (const [i,r] of csv.entries()) {
      const o=list[i];
      assert.equal(r[1],o.end);
      assert.equal(r[2],"");
      assert.equal(r[4],o.amount);
      assert.equal(r[8],o.total);
      assert.equal(r[6]+r[7],o.total);
      assert.equal(r[12],o.filed+"T"+editions.find(e=>e[1]===o.accession)[2]+"-05:00");
      assert.ok(r[11]<day);
      assert.ok(r[14].endsWith(o.accession+"-index.html"));
      assert.ok(r[15].endsWith("/R2.htm"));
      assert.ok(r[16].startsWith("https://www.sec.gov/Archives/edgar/data/19584/"+o.accession.replaceAll("-","")+"/"));
      assert.equal(r[17],day);
    }
  }
});
test("each verified 10-K has exactly three supported columns and a strict filing cutoff",()=>{
  for (const [i,[filed,accession]] of editions.entries()) {
    const p=packet(true);
    for (const [j,h] of p.history.entries()) {
      h.evidence.revenue={tag:"Revenues",accession,filed};
      const visible=j>=i && j<=i+2;
      assert.equal(api.issuerRevenueEligible(19584,h,filed),false);
      assert.equal(api.issuerRevenueEligible("19584",h,before),visible);
      assert.equal(api.reviewedIssuerRevenue(cik,[h],before).length,+visible);
      h.values.revenue=archive[j][1]*1000;
      h.evidence.revenue.tag=segment;
      assert.equal(api.issuerRevenueEligible(cik,h,before),false);
      assert.equal(api.reviewedIssuerRevenue(cik,[h],before).length,+visible);
    }
  }
});
test("a tag, date or amount substitution cannot bind a segment to issuer sales",()=>{
  const original=packet(true).history[1];
  const receipt=original.evidence.revenue;
  Object.assign(receipt,{cik,form:"10-K",start:"2024-01-01",end:"2024-12-31",currency:"USD",unit:"USD",
    value:2431287000,taxonomy:"us-gaap"});
  assert.equal(api.issuerRevenueEligible(cik,original,before),true);
  for (const patch of [{value:"2431287000"},{value:2431287001},{value:undefined},{cik:"0000320193"},
    {start:"2024-01-02"},{end:"2023-12-31"},{filed:"2026-02-26"},{unit:"EUR"},{currency:"EUR"},
    {taxonomy:"ifrs-full"},{form:"10-K/A"},{source_url:"https://example.org/"},{accession:"broken"},
    {accession:"0000000000-26-000000"},{tag:segment},{tag:"SalesRevenueNet"}]) {
    const h=structuredClone(original);
    Object.assign(h.evidence.revenue,patch);
    assert.equal(api.issuerRevenueEligible(cik,h,before),false,JSON.stringify(patch));
    assert.equal(api.reviewedIssuerRevenue(cik,[h],before).length,0);
  }
  for (const patch of [{period_starts:{revenue:"2024-01-02"}},{cik:19583},{annual_exclusions:{revenue:"held"}},
    {revenue_review:{status:"withheld"}},{values:{revenue:1530978000}}]) {
    assert.equal(api.issuerRevenueEligible(cik,{...original,...patch},before),false);
  }
  const h=packet().history[1];
  assert.equal(api.issuerRevenueEligible("0000000001",h,before),true);
  h.evidence.revenue.tag="Revenues";
  assert.equal(api.issuerRevenueEligible(cik,h,before),false);
  assert.equal(api.reviewedIssuerRevenue(cik,[original,original],before).length,0);
  const wrongDay=structuredClone(original);
  wrongDay.evidence.operating_income.filed="2026-02-10";
  assert.equal(api.reviewedIssuerRevenue(cik,[wrongDay],before).length,0);
  assert.equal(api.reviewedIssuerRevenue(cik,[original,{...original,values:{}}],before).length,0);
  const later=structuredClone(original);
  Object.assign(later.evidence.revenue,{accession:"0001562762-26-100000",filed:"2026-05-11",form:"10-K/A"});
  assert.equal(api.issuerRevenueEligible(cik,later,before),true);
  assert.equal(api.reviewedIssuerRevenue(cik,[later],before).length,0);
  delete later.evidence.revenue.value;
  assert.equal(api.issuerRevenueEligible(cik,later,before),false);
});

// Same summary shape as the published CHE row. A positive control uses
// exact company totals from the 10-Ks, with durations in days / 365.25.
function summary(fresh) {
  const p=fresh?boundPacket(true):packet();
  const [h,prior]=p.history;
  const {period_end,evidence,values:metrics}=h;
  const growth=fresh?2529978/2431287-1:.6525240728475523;
  const values={operating_margin:338246/2529978,fcf:325477000,revenue_growth_consistency:fresh ? .8 : .6,
    operating_margin_change:fresh ? -.017045094351435475 : -.1056896562065433,
    revenue_cagr_3y:fresh ? .05820511935257744 : .28163794946487464,
    revenue_cagr_5y:fresh ? .03999302972822072 : .13646579678970894};
  return {...row,period_end,period_starts:h.period_starts,prior_end:prior.period_end,evidence,metrics,selection:{values},
    model:{defaults:{revenue_growth:Math.min(.2,growth),operating_margin:values.operating_margin}},
    screens:{
      quality:{reason:"screened",run_id:"quality-run",score:66.63,rank:214,signals:{operating_margin:values.operating_margin},
        components:{operating_margin_stability:{value:fresh?-.009848507467277447:-.05434731403613649,percentile:62.93}}},
      growth:{reason:"screened",run_id:"growth-run",score:62.73,rank:571,signals:{revenue_growth:growth},
        components:{revenue_cagr_3y:{value:values.revenue_cagr_3y,percentile:80.83},revenue_growth_1y:{value:growth,percentile:91.54}}},
      event_driven:{reason:"screened",run_id:"event-run",score:2.08,rank:5117}
    }};
}
test("scans, saved comparison and display copies agree while archived runs remain unchanged",()=>{
  for(const fresh of [false,true]) {
    const r=summary(fresh), {screens,selection,metrics,model}=r;
    const saved=structuredClone(screens), originalScreens=new Map([[r,saved]]);
    const original=JSON.stringify({screens,selection,metrics,model});
    const inputs={...report,rows:[r]};
    const desk=vm.runInNewContext(code+";({localScan,savedUniverse})",
      {TextEncoder,report:inputs,originalScreens,$:()=>({addEventListener(){}})});
    const displayed=originalScreens.get(r);
    for (const shown of [r.screens,displayed]) {
      assert.equal(shown.growth.score,fresh?62.73:null);
      assert.equal(shown.growth.rank,fresh?571:null);
      assert.equal(shown.quality.score,fresh?66.63:null);
      assert.equal(shown.quality.run_id,"quality-run");
      assert.equal(shown.event_driven.rank,5117);
      assert.equal(shown.quality.signals.operating_margin,338246/2529978);
      assert.equal(shown.growth.signals.revenue_growth,fresh?2529978/2431287-1:null);
      const scan=weights=>desk.localScan([{...r,screens:shown}],{strategy:"growth",minScore:0,limit:10,weights},
        {weights:{revenue_growth_1y:1}}).matches[0]?.score;
      assert.equal(scan(null),fresh?62.73:undefined);
      assert.equal(scan({revenue_growth_1y:1}),fresh?91.54:undefined);
    }
    const pair=desk.savedUniverse([r],originalScreens,"quality","event_driven").data[0];
    assert.equal(pair.state,fresh?"Both":"Right only");
    for (const key of ["revenue_growth_consistency","operating_margin_change","revenue_cagr_3y","revenue_cagr_5y"])
      assert.equal(r.selection.values[key],fresh?selection.values[key]:null);
    assert.equal(r.model.defaults.revenue_growth,fresh?2529978/2431287-1:null);
    assert.equal(r.metrics.revenue,2529978000);
    assert.equal(r.selection.values.fcf,325477000);
    assert.equal(JSON.stringify({screens,selection,metrics,model}),original);
    assert.deepEqual(saved,screens);
  }
});
