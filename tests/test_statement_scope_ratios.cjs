"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const cik="0000066740", cutoff="2026-12-25", disclosure="2025-02-05";
const code=["terminal","valuation","fmp_research"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const a=vm.runInNewContext(code+";({annualReceipts,issuerCashConversion,annualFactorView,issuerReturnDrivers,"+
  "issuerReturnChanges,statementMix,statementMixExport,statementDefaults,publishedAnnualFacts,publishedRatios})",
  {TextEncoder,report:{as_of:cutoff,sec_issuers:true}});
const source="https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm";
const receipts={
  2023:["0000066740-24-000016","2024-02-07"],
  2024:["0000066740-25-000006",disclosure],
  2025:["0000066740-26-000014","2026-02-03"]
};
const tags={revenue:"RevenueFromContractWithCustomerExcludingAssessedTax",
  operating_income:"OperatingIncomeLoss",net_income:"NetIncomeLoss",
  operating_cash:"NetCashProvidedByUsedInOperatingActivities",capex:"PaymentsToAcquirePropertyPlantAndEquipment",
  depreciation_amortization:"DepreciationDepletionAndAmortization",
  investing_cash:"NetCashProvidedByUsedInInvestingActivities",financing_cash:"NetCashProvidedByUsedInFinancingActivities",
  assets:"Assets",equity:"StockholdersEquity"};
// 3M 10-Ks, USD millions. The latest two-year balance sheet and three-year
// income and cash statements have different comparative columns.
const data={
  2025:[24948,4629,3250,2306,910,1308,1350,-4016,37733,4702],
  2024:[24575,4822,4173,1819,1181,1363,-3206,1098,39868,3842],
  2023:[24610,-10689,-6995,6680,1615,1987,-1207,-3147,50580,4807],
  2022:[26161,4369,5777,5591,1749,1831,-1046,-5350,46455,14722]
};
function annual(year,edition=Math.min(2025,year+2),legacy=false){
  const row={period_end:year+"-12-31",values:{},evidence:{}};
  const amounts=[...data[year]];
  if(edition===2023) [amounts[0],amounts[1]]=year===2023?[32681,-9128]:[34229,6539];
  for(const [i,[key,tag]] of Object.entries(tags).entries()){
    const [accession,filed]=receipts[i>=8?Math.min(year+1,edition):edition];
    row.values[key]=amounts[i]*1e6;
    row.evidence[key]={accession,filed,tag,...(i>=8 || legacy?{}:{start:year+"-01-01"})};
  }
  row.values.free_cash_flow=row.values.operating_cash-row.values.capex;
  return row;
}
const read=(history,before=cutoff,id=cik)=>a.annualReceipts({history,cik:id},before);
const ratio=(year,key)=>year.calculations.find(c=>c.name===key).value;
const measure=(row,key)=>row.rows.find(c=>c.label===key);
const close=(actual,expected)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-10,String(actual));

test("3M both comparative editions retain the reported amounts and withhold mixed ratios only",()=>{
  for(const legacy of [true,false]) {
    for(const [year,edition] of [[2022,2024],[2023,2024],[2024,2024],[2023,2025],[2024,2025]]) {
      const row=annual(year,edition,legacy), frozen=structuredClone(row), end=row.period_end;
      const [y]=read([row]), [factor]=a.annualFactorView([y],end,cutoff);
      assert.equal(y.mixedScope.source,source);
      assert.equal(y.mixedScope.filed,disclosure);
      assert.equal(factor.fcf,null);
      close(factor.margin,data[year][1]/data[year][0]*100);
      assert.equal(ratio(y,"Free cash flow"),row.values.free_cash_flow);
      const [cc]=a.issuerCashConversion([y]);
      assert.equal(measure(cc,"Free cash flow").now,row.values.free_cash_flow);
      assert.equal(measure(cc,"PP&E payments").now,row.values.capex);
      for(const name of ["Capex / revenue","FCF margin"]) {
        assert.equal(measure(cc,name).now,null);
        assert.equal(measure(cc,name).reason,y.mixedScope.reason);
      }
      if(year!==2023) close(measure(cc,"Cash conversion").now,data[year][3]/data[year][2]);
      const mix=a.statementMixExport(a.statementMix([y],0),cik,cutoff);
      const held=mix.filter(v=>v[2]==="Cash" || v[3]==="net_income");
      assert.equal(held.length,6);
      for(const line of held){
        assert.equal(line[5],null);
        assert.equal(line[8],y.mixedScope.reason);
        assert.equal(line[9],row.values[line[3]]);
        assert.equal(line[13],row.values.revenue);
        assert.equal(line[19],source);
      }
      if(!legacy) {
        const facts=a.publishedAnnualFacts([row],cik,cutoff);
        const ratios=a.publishedRatios(facts);
        assert.ok(!ratios.has(end+"/Net margin"));
        close(ratios.get(end+"/Operating margin").value,factor.margin);
      }
      assert.deepEqual(row,frozen);
    }
  }
});

test("before and after the note, the original statements and FY2025 remain independently usable",()=>{
  for(const [period,edition,date] of [[2022,2023,disclosure],[2023,2023,"2024-02-08"],
      [2023,2023,cutoff],[2025,2025,cutoff]]){
    const h=annual(period,edition),[y]=read([h],date),[f]=a.annualFactorView([y],h.period_end,date);
    assert.equal(y.mixedScope,undefined);
    close(f.fcf,h.values.free_cash_flow/h.values.revenue*100);
    close(measure(a.issuerCashConversion([y])[0],"Capex / revenue").now,h.values.capex/h.values.revenue*100);
    const ratios=a.publishedRatios(a.publishedAnnualFacts([h],cik,date));
    close(ratios.get(h.period_end+"/Net margin").value,h.values.net_income/h.values.revenue*100);
  }
  const h=annual(2023,2024),year=read([h]);
  assert.doesNotMatch(JSON.stringify(read([h],disclosure)),/R12\.htm|0000066740-25-000006/);
  assert.doesNotMatch(JSON.stringify(a.annualFactorView(year,h.period_end,disclosure)),/R12\.htm|0000066740-25-000006/);
  assert.equal(a.annualFactorView(year,h.period_end,"2025-02-06")[0].mixedScope.source,source);
  assert.equal(read([h],cutoff,"0000789019")[0].mixedScope,undefined);
});

test("later unverified amendments cannot re-enable a native margin or a default",()=>{
  const defaults=h=>a.statementDefaults({...h,cik,history:[h],metrics:h.values,
    model:{defaults:{fcff_to_nopat:.8,ebitda_margin:.2},warnings:[]}});
  const h=annual(2024), clean=annual(2025);
  for(const altered of [false,true]) {
    if(altered) for(const item of Object.values(h.evidence))
      Object.assign(item,{accession:"0000000001-26-999002",form:"10-K/A",filed:"2026-05-22"});
    const [year]=read([h]);
    assert.equal(year.mixedScope.reason,altered?"Unverified reporting scope":"Continuing and consolidated operations");
    const d=defaults(h);
    for(const key of ["capex_ratio","da_ratio","fcff_to_nopat","ebitda_margin"]) assert.equal(d[key],null);
  }
  close(defaults(clean).capex_ratio,910/24948);
  close(defaults(clean).da_ratio,1308/24948);
  assert.equal(defaults(clean).fcff_to_nopat,.8);
  const damaged=annual(2024);
  damaged.evidence.revenue.filed="2025-01-01";
  assert.equal(read([damaged])[0].mixedScope,undefined);
  assert.equal(read([damaged])[0].lines.find(r=>r.key==="revenue").value,null);
  assert.equal(defaults(damaged).capex_ratio,null);
  const original=annual(2023,2023);
  close(defaults(original).capex_ratio,1615/32681);
  const mixed=[annual(2024),original];
  const published=a.publishedRatios(a.publishedAnnualFacts(mixed,cik,cutoff));
  assert.equal(published.has("2024-12-31/Revenue growth"),false);
  close(published.get("2023-12-31/Net margin").value,-6995/32681*100);
});

test("FY2024 direct consolidated returns survive without a DuPont attribution or mixed cash change",()=>{
  const history=[2025,2024,2023,2022].map(y=>annual(y)), years=read(history);
  const d=a.issuerReturnDrivers(years);
  assert.equal(d[0].reason,undefined);
  close(d[0].margin,3250/24948*100);
  assert.equal(d[1].margin,undefined);
  assert.equal(d[1].turnover,undefined);
  close(d[1].roa,4173/((39868+50580)/2)*100);
  close(d[1].roe,4173/((3842+4807)/2)*100);
  assert.equal(d[1].roa,ratio(years[1],"ROA"));
  assert.equal(d[1].roe,ratio(years[1],"ROE"));
  assert.equal(a.issuerReturnChanges(d)[0].delta,undefined);
  const [current]=a.issuerCashConversion(years);
  assert.equal(measure(current,"Free cash flow").change,758e6);
  close(measure(current,"FCF margin").now,1396/24948*100);
  assert.equal(measure(current,"FCF margin").previous,null);
  assert.equal(measure(current,"FCF margin").change,null);
  const [head,earlier]=a.statementMixExport(a.statementMix(years,0),cik,cutoff).filter(x=>x[3]==="capex");
  close(head[5],910/24948*100);
  assert.equal(head[7],null);
  assert.equal(earlier[5],null);
  assert.equal(head[19],source);
});

test("MSFT stored FCF contradiction withholds both changes but keeps raw cash and other years",()=>{
  const msft="0000789019",names=["revenue","operating_cash","capex"];
  for(const bad of [71611e6+42,null,"71611000000",NaN,"excluded"]){
    const history=[[331839,182935,115948],[281724,136162,64551],[245122,118548,44477]].map((r,i)=>({
      period_end:(2026-i)+"-06-30",values:{revenue:r[0]*1e6,operating_cash:r[1]*1e6,capex:r[2]*1e6,
        free_cash_flow:(r[1]-r[2])*1e6},evidence:Object.fromEntries(names.map(k=>
          [k,{tag:tags[k],accession:"0001193125-26-323660",filed:"2026-07-29"}]))}));
    const clean=a.issuerCashConversion(read(history,cutoff,msft));
    assert.equal(measure(clean[0],"Free cash flow").change,-4624e6);
    if(bad==="excluded") history[1].annual_exclusions={free_cash_flow:"source_conflict"};
    else history[1].values.free_cash_flow=bad;
    const years=read(history,cutoff,msft), [now,prior]=a.issuerCashConversion(years);
    for(const label of ["Free cash flow","FCF margin"]) {
      assert.equal(measure(now,label).previous,null);
      assert.equal(measure(prior,label).now,null);
      assert.equal(measure(now,label).change,null);
      assert.equal(measure(prior,label).change,null);
      assert.match(measure(prior,label).reason,/Stored free cash flow/);
    }
    assert.equal(measure(now,"Free cash flow").now,66987e6);
    assert.equal(measure(prior,"Operating cash").now,136162e6);
    assert.equal(measure(prior,"PP&E payments").now,64551e6);
    assert.equal(measure(prior,"Free cash flow").previous,74071e6);
    close(measure(prior,"Capex / revenue").now,64551/281724*100);
  }
});
