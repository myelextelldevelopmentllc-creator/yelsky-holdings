const {test} = require("node:test");
const fs=require("node:fs"), assert=require("node:assert/strict"), vm=require("node:vm");
const source=name=>fs.readFileSync("research/"+name+".js","utf8");
const cut="2026-12-25", cik="0000066740", day="2025-02-05";
const api=vm.runInNewContext(source("terminal")+"\n"+source("valuation")+
  ";({annualPresentationReview,annualReceipts,annualFactorView,filedComparison,filedSheets,"+
  "selectedFiledLines,statementMix,statementMixExport,sourcedGrowth})",
  {TextEncoder,report:{as_of:cut,sec_issuers:true}});
const data=x=>JSON.parse(JSON.stringify(x));

// Consolidated 3M R3 columns in USD millions. Retain original receipts and
// distinguish the year of the audited statement from that of its filing.
const filings={
  2022:["0000066740-23-000014","2023-02-08"],
  2023:["0000066740-24-000016","2024-02-07"],
  2024:["0000066740-25-000006","2025-02-05"],
  2025:["0000066740-26-000014","2026-02-03"]
};
const tags={revenue:"Revenues",cost_of_revenue:"CostOfRevenue",
  operating_income:"OperatingIncomeLoss",selling_general_administrative:"SellingGeneralAndAdministrativeExpense",
  tax_expense:"IncomeTaxExpenseBenefit",net_income:"NetIncomeLoss",
  pretax_income:"IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest"};
const original={
  2020:[32184,16605,7161,6929,1337,5449,6795],
  2021:[35355,18795,7369,7197,1285,5921,7204],
  2022:[34229,19232,6539,9049,612,5777,6392],
  2023:[32681,18477,-9128,21526,-2691,-6995,-9688]
};
const later={
  2022:[26161,15853,4369,7232,188,5777,4204],
  2023:[24610,14983,-10689,19198,-2867,-6995,-11271],
  2024:[24575,14447,4822,4221,804,4173,4819],
  2025:[24948,14991,4629,3997,1003,3250,4213]
};
function year(period,edition,tag="Revenues") {
  const [accession,filed]=filings[edition];
  const row={period_end:period+"-12-31",values:{},evidence:{}};
  const inputs=(edition<2024?original:later)[period];
  for(const [i,key] of Object.keys(tags).entries()){
    row.values[key]=inputs[i]*1e6;
    row.evidence[key]={tag:key==="revenue"?tag:tags[key],accession,filed,start:period+"-01-01"};
  }
  // The note reports the narrower R&D amount in tenths of a billion.
  const research={2022:[1.1,1.2,1.1],2023:[1,1.1,1.2],2024:[.7,.7,.8]};
  if (research[edition]) {
    row.values.research_development=research[edition][edition-period]*1e9;
    row.evidence.research_development={tag:"ResearchAndDevelopmentExpense",accession,filed,start:period+"-01-01"};
  }
  return row;
}
const compare=(history,id=cik,end=cut)=>api.annualReceipts({history,cik:id},end);
const growth=(years,index=0)=>api.filedComparison(years,index,"Income").find(r=>r.name==="revenue");
const pct=(current,prior)=>100*(current-prior)/prior;
const close=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-10,String(a)+" vs "+b);

test("the dated reconciliation is issuer-specific, limited to reviewed lines and has no future links",()=>{
  assert.equal(api.annualPresentationReview(cik,day),null);
  for(const id of [66740,"66740",cik]) {
    const proof=api.annualPresentationReview(id,"2025-02-06");
    assert.equal(proof.filed,day);
    assert.equal(proof.accession,filings[2024][0]);
    assert.equal(proof.source,"https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm");
    assert.deepEqual(data(proof.periods).sort(),["2022-12-31","2023-12-31"]);
    assert.ok(proof.fields.includes("revenue") && proof.fields.includes("operating_income"));
    assert.ok(!proof.fields.includes("net_income"));
    assert.doesNotMatch(JSON.stringify(proof),/0000066740-26-000014|2026-02-03/);
    assert.equal(proof.columns.revenue[1]["2025-12-31"],undefined);
  }
  for(const id of ["0000924613","0000946394","0000789019","",["66740"],null,{},Infinity,"00000066740"])
    assert.equal(api.annualPresentationReview(id,cut),null);
});

test("the four audited filing dates, three fiscal columns and amounts hold independently",()=>{
  for (const edition of [2022,2023,2024,2025]) for (const end of [edition,edition-1,edition-2]) {
    const row=year(end,edition);
    const read=r=>compare([r])[0].lines;
    const lines=read(row);
    for (const k of Object.keys(row.values)) {
      assert.equal(lines.find(x=>x.key===k).value,row.values[k],edition+" "+end+" "+k);
      const damaged=data(row);
      damaged.values[k]+=1;
      const inspected=read(damaged);
      assert.equal(inspected.find(x=>x.key===k).reason,"Incompatible receipt");
      assert.equal(inspected.find(x=>x.key===k).url,undefined);
      assert.equal(inspected.filter(x=>x.url).length,Object.keys(row.values).length-1);
    }
    const legacy=data(row);
    for (const r of Object.values(legacy.evidence)) delete r.start;
    assert.equal(read(legacy).filter(x=>x.url).length,Object.keys(row.values).length);
    for (const bad of [{filed:edition+"-12-31"},{form:"10-K/A"},{start:end+"-01-02"}]) {
      const changed=data(row);
      for (const r of Object.values(changed.evidence)) Object.assign(r,bad);
      assert.equal(read(changed).filter(x=>x.url).length,0);
    }
    const shifted=data(row);
    shifted.period_end=(edition-3)+"-12-31";
    for (const r of Object.values(shifted.evidence)) r.start=(edition-3)+"-01-01";
    assert.equal(read(shifted).filter(x=>x.url).length,0);
  }
});

test("reversing the cutoff cannot admit a backdated accession or an unknown early FY2025 release",()=>{
  const altered=[year(2023,2024),year(2022,2024)];
  for (const row of altered) for (const e of Object.values(row.evidence)) e.filed="2025-01-01";
  const old=compare(altered,cik,"2025-02-04");
  assert.equal(growth(old).growth,null);
  assert.doesNotMatch(JSON.stringify(old),/0000066740-25-000006|R12\.htm|2025-02-05/);
  const early=year(2025,2025),on="2026-02-03";
  for (const e of Object.values(early.evidence))
    Object.assign(e,{filed:"2026-01-28",accession:"0000000001-26-999001"});
  const pair=[early,year(2024,2024)];
  assert.equal(growth(compare(pair,cik,on)).growth,null);
  const full=compare(pair);
  const before=api.annualFactorView(full,early.period_end,on)[0];
  assert.equal(before.growth,null);
  assert.equal(before.margin,null);
  assert.doesNotMatch(JSON.stringify(before),/24948000000|2026-02-03/);
  close(api.annualFactorView(full,early.period_end,"2026-02-04")[0].growth,pct(24948,24575));
});

test("the narrower R&D expense is independent of related costs and stays comparable within a basis",()=>{
  const name="research development";
  const find=rows=>api.filedComparison(compare(rows),0,"Income").find(x=>x.name===name);
  const pair=[year(2023,2024),year(2022,2024)];
  const ok=find(pair);
  assert.equal(ok.a,700e6);
  assert.equal(ok.delta,-100e6);
  assert.equal(ok.growth,-12.5);
  const disputed=find([year(2022,2024),year(2021,2023)]);
  assert.equal(disputed.reason,"Reporting scope changed");
  assert.equal(disputed.delta,null);
  pair[0].values.research_development=1154e6;
  assert.equal(find(pair).reason,"Incompatible receipt");
  close(growth(compare(pair)).growth,pct(24610,26161));
});

test("a wrong accession and an unrecognized amount in a single amendment block only affected lines",()=>{
  const asIssued=year(2023,2023);
  for (const r of Object.values(asIssued.evidence))
    Object.assign(r,{accession:filings[2025][0],filed:filings[2025][1]});
  const bad=compare([asIssued,year(2022,2023)]);
  assert.equal(growth(bad).reason,"Incompatible receipt");
  assert.equal(api.filedComparison(bad,0,"Income").find(x=>x.name==="net income").delta,(-6995-5777)*1e6);
  const pair=[year(2023,2024),year(2022,2024)];
  for (const row of pair) for (const r of Object.values(row.evidence))
    Object.assign(r,{accession:"0000000001-25-999001",filed:"2025-07-02",form:"10-K/A"});
  pair[0].values.revenue=123e6;
  const edited=compare(pair),r=growth(edited);
  assert.equal(r.a,123e6);
  assert.equal(r.delta,null);
  assert.equal(r.growth,null);
  assert.equal(api.annualFactorView(edited,"2023-12-31",cut)[0].growth,null);
  assert.equal(api.filedComparison(edited,0,"Income").find(x=>x.name==="operating income").delta,(-10689-4369)*1e6);
});

test("a sales scope break suppresses derived changes while preserving the amounts, sources and unchanged scope",()=>{
  const years=compare([year(2022,2024),year(2021,2023)]);
  const items=api.filedComparison(years,0,"Income");
  for(const key of ["revenue","cost of revenue","operating income","selling general administrative","tax expense"]){
    const r=items.find(x=>x.name===key);
    assert.ok(Number.isFinite(r.a)&&Number.isFinite(r.b),key);
    assert.equal(r.reason,"Reporting scope changed",key);
    assert.equal(r.delta,null);
    assert.equal(r.growth,null);
    assert.ok(r.pairs[0].every(x=>x.url && x.accession));
  }
  const net=items.find(x=>x.name==="net income");
  assert.equal(net.delta,-144e6);
  close(net.growth,pct(5777,5921));
  const one=api.selectedFiledLines(items,"revenue","review").filter(x=>x.name==="revenue");
  assert.equal(one.length,1);
  assert.equal(api.selectedFiledLines(one,"","changes").length,0);
  const [sheet,receipts]=api.filedSheets(years,0,one,cik,cut);
  assert.deepEqual(data(sheet.rows[0].slice(4,10)),[26161e6,35355e6,null,"USD",null,"Reporting scope changed"]);
  assert.deepEqual(data(sheet.rows[0].slice(10)),[day,filings[2024][0],years[0].presentation.source]);
  assert.match(JSON.stringify(receipts),/0000066740-25-000006/);
  assert.match(JSON.stringify(receipts),/0000066740-24-000016/);
});

test("the two retained archive receipts still cross scope when SEC revenue tag aliases match exactly",()=>{
  const rows=[year(2022,2024),year(2021,2023)];
  const tag="RevenueFromContractWithCustomerExcludingAssessedTax";
  rows[0].evidence.revenue={tag,filed:day,accession:filings[2024][0]};
  rows[1].evidence.revenue={tag,filed:filings[2022][1],accession:filings[2022][0]};
  const actual=compare(rows);
  const r=growth(actual);
  assert.equal(r.a,26161e6);
  assert.equal(r.b,35355e6);
  assert.equal(r.delta,null);
  assert.equal(r.growth,null);
  const old=api.annualFactorView(actual,"2022-12-31",day);
  assert.equal(old[0].growth,null);
  assert.doesNotMatch(JSON.stringify(old),/0000066740-25-000006|R12\.htm|2025-02-05/);
  const now=api.annualFactorView(actual,"2022-12-31","2025-02-06");
  assert.equal(now[0].growth,null);
  assert.equal(now[0].presentation.filed,day);
  close(now[0].margin,4369/26161*100);
});

test("preserve continuing common-size cells and withhold their cross-scope difference",()=>{
  const years=compare([year(2022,2024),year(2021,2023)]);
  const mix=api.statementMix(years,0);
  for(const name of ["revenue","operating_income"]){
    const r=mix.series.find(x=>x.key===name);
    assert.equal(r.change,null);
    assert.equal(r.reason,"Reporting scope changed");
    assert.ok(r.cells.every(c=>Number.isFinite(c.percent)));
    const exported=api.statementMixExport(mix,cik,cut).filter(row=>row[3]===name);
    assert.equal(exported[0][7],null);
    assert.equal(exported[0][8],r.reason);
    assert.equal(exported[1][8],"");
  }
  // The FY2022 comparative excludes Solventum sales but its reported
  // net income includes $1,764m from discontinued operations (Note 2).
  const net=mix.series.find(r=>r.key==="net_income");
  assert.equal(net.change,null);
  assert.equal(net.cells[0].amount.value,5777e6);
  assert.equal(net.cells[0].percent,null);
  assert.equal(net.cells[0].reason,"Continuing and consolidated operations");
  close(net.cells[1].percent,5921/35355*100);
});

test("both pre-separation and continuing annual comparisons remain valid across different publications",()=>{
  for(const [a,b,end] of [
    [year(2022,2022),year(2021,2022),"2023-02-09"],
    [year(2022,2023),year(2021,2022),"2025-02-05"],
    [year(2022,2023),year(2021,2022),cut],
    [year(2023,2023),year(2022,2023),cut],
    [year(2023,2024),year(2022,2024),"2025-02-06"],
    [year(2023,2025),year(2022,2024),cut],
    [year(2024,2025),year(2023,2024),cut],
    [year(2025,2025),year(2024,2025),cut]]) {
    const periods=compare([a,b],cik,end),r=growth(periods);
    assert.equal(r.reason,"");
    assert.equal(r.delta,a.values.revenue-b.values.revenue);
    close(r.growth,pct(a.values.revenue,b.values.revenue));
    close(api.annualFactorView(periods,a.period_end,end)[0].growth,r.growth);
    assert.ok(Number.isFinite(api.statementMix(periods,0).series[0].change));
  }
  for(const [a,b] of [[year(2023,2023),year(2022,2024)],[year(2024,2024),year(2023,2023)]])
    assert.equal(growth(compare([a,b])).growth,null);
  // An accession prefix cannot stand in for issuer evidence.
  const unrelated=compare([year(2022,2024),year(2021,2022)],"0000000420");
  close(growth(unrelated).growth,pct(26161,35355));
});

test("late dates cannot turn an earlier amount into a continuing amount in either direction",()=>{
  // These altered edition identifiers are negative controls only.
  function amended(row,n) {
    for (const r of Object.values(row.evidence)) {
      r.filed="2025-07-02";
      r.accession="0000000001-25-99900"+n;
    }
    return row;
  }
  for (const [a,b] of [
    [year(2024,2024),amended(year(2023,2023),1)],
    [amended(year(2023,2023),1),year(2022,2024)],
    [year(2023,2025),amended(year(2022,2022),2)],
    [amended(year(2022,2024),1),amended(year(2021,2022),2)]
  ]) {
    const years=compare([a,b]);
    assert.equal(growth(years).delta,null);
    assert.equal(growth(years).growth,null);
    assert.equal(api.annualFactorView(years,a.period_end,cut)[0].growth,null);
  }
  const earlier=compare([amended(year(2023,2023),1),amended(year(2022,2022),2)]);
  close(growth(earlier).growth,pct(32681,34229));
  const later=compare([amended(year(2023,2024),1),amended(year(2022,2024),2)]);
  close(growth(later).growth,pct(24610,26161));
  const changed=year(2023,2024);
  changed.values.revenue=32681e6;
  assert.equal(growth(compare([year(2024,2024),changed])).delta,null);
  const unknown=amended(year(2022,2022),1);
  unknown.values.revenue=123;
  assert.equal(growth(compare([year(2023,2024),unknown])).growth,null);
});

test("the model growth default cannot hide the scope break behind a bounded assumption",()=>{
  function model(a,b) {
    const supplied=Math.max(-.2,Math.min(.2,a.values.revenue/b.values.revenue-1));
    return {cik,period_end:a.period_end,prior_end:b.period_end,history:[a,b],metrics:a.values,
      history_path:"index-financials/"+cik+".json",model:{defaults:{revenue_growth:supplied}}};
  }
  const mixed=model(year(2022,2024),year(2021,2022));
  assert.equal(mixed.model.defaults.revenue_growth,-.2);
  assert.equal(api.sourcedGrowth(mixed),null);
  assert.equal(mixed.model.defaults.revenue_growth,-.2);
  const original=model(year(2022,2023),year(2021,2022));
  close(api.sourcedGrowth(original),34229/35355-1);
  const current=model(year(2025,2025),year(2024,2025));
  close(api.sourcedGrowth(current),24948/24575-1);
});
