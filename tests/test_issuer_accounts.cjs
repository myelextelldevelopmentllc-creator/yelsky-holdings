const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const test=require("node:test");
const report={snapshot_id:"published",as_of:"2026-12-19",sec_issuers:2,rows:[]};
const row={ticker:"A",cik:"0000000001",history_path:"index-financials/0000000001.json"};
const other={ticker:"B",cik:"0000000002"};
report.rows=[row,other,{...other,ticker:"B.A"},{...other,ticker:"A"}];
const src=file=>fs.readFileSync("research/"+file+".js","utf8");
const calls=[];
const {issuerDebtHistory:debt,issuerReturnDrivers:drivers,issuerAccounts:read,issuerTagHistory:tags,issuerAccountPeer:peer,issuerAccountHistory:load}=
  vm.runInNewContext(src("valuation")+"\n"+src("terminal")+
    ";({issuerDebtHistory,issuerReturnDrivers,issuerAccounts,issuerTagHistory,issuerAccountPeer,issuerAccountHistory})",{
    report,TextEncoder,fetch:async (path,options)=>{
      calls.push([path,options]);
      return {ok:true,json:()=>({})};
    }});
const sample=year=>{
  const base={filed:year+"-07-31",accession:"0000000001-"+String(year).slice(2)+"-123456"};
  return {period_end:year+"-06-30",values:{revenue:0,assets:100,net_income:12,liabilities:25},
    evidence:{revenue:{...base,tag:"Revenues"},assets:{...base,tag:"Assets"},
      net_income:{...base,tag:"NetIncomeLoss"},liabilities:{...base,tag:"Liabilities"}}};
};
// The accounting tests below supply no embedded summary. Bind their
// packets explicitly, including the deliberately out-of-order periods.
const packet={cik:row.cik,as_of:report.as_of,snapshot_id:report.snapshot_id,history:[sample(2025),sample(2026)]};
const run=(p=packet,date=report.as_of)=>read(row,p,date);
test("issuer resolution treats multiple tickers as one issuer and rejects collisions",()=>{
  assert.equal(peer(" 2 ",row).cik,other.cik);
  assert.equal(peer(" b.a ",row).cik,other.cik);
  assert.throws(()=>peer("A",row),/Multiple/);
  assert.throws(()=>peer("0000000001",row),/different/);
  assert.throws(()=>peer("UNKNOWN",row),/No published/);
});
test("only the selected issuer's exact same-origin path can load",async()=>{
  for (const history_path of ["index-financials/0000000002.json","https://other.invalid/data","../data"])
    await assert.rejects(load({...row,history_path}),/No published/);
  assert.equal(calls.length,0);
  await load(row);
  assert.equal(calls[0][0],row.history_path);
  assert.equal(calls[0][1].credentials,"omit");
  assert.equal(calls[0][1].mode,"same-origin");
  assert.equal(calls[0][1].redirect,"error");
});
test("snapshot, filing and calendar bounds fail closed",()=>{
  for (const edit of [{cik:undefined},{cik:other.cik},{as_of:"2026-12-18"},{snapshot_id:"old"},{history:null}])
    assert.throws(()=>run({...packet,...edit}),/publication/);
  for (const invalid of ["2026-02-29","2026-12-20","",null])
    assert.throws(()=>run(packet,invalid),/cutoff/);
  assert.throws(()=>run({...packet,history:[sample(2025),sample(2025)]}),/Duplicate/);
  assert.equal(run(packet,"2026-07-31").years[0].period,"2025-06-30");
  assert.equal(run(packet,"2026-08-01").years[0].period,"2026-06-30");
  assert.equal(run(packet,"2025-07-31").years.length,0);
  assert.equal(run({...packet,history:[]}).years.length,0);
});
test("conflicting revenue or debt filing dates suppress the whole accession, retaining prior receipts",()=>{
  for (const [field,date] of [["revenue","2026-06-29"],["debt_current","2026-12-19"]]) {
    const copy=structuredClone(packet);
    const h=copy.history[1];
    h.evidence[field]={...h.evidence.assets,tag:field==="revenue"?"Revenues":"LongTermDebtCurrent",filed:date};
    h.values[field]=1;
    const years=run(copy).years;
    assert.deepEqual(Array.from(years,y=>y.period),["2025-06-30"]);
    assert.ok(years[0].lines.every(x=>x.accession!=="0000000001-26-123456"));
  }
});

test("literal tags and zero survive, changes and missing receipts stay distinct",()=>{
  const state=tags(run().years,"revenue");
  assert.equal(state.state,"Same tag");
  assert.equal(state.facts[0].value,0);
  assert.equal(state.facts[0].url,"https://www.sec.gov/Archives/edgar/data/1/000000000126123456/0000000001-26-123456-index.htm");
  const changed=structuredClone(packet);
  changed.history[0].evidence.revenue.tag="SalesRevenueNet";
  assert.equal(tags(run(changed).years,"revenue").state,"Tag changed");
  assert.equal(tags(run().years,"capex").state,"No receipt");
  for (const edit of [{taxonomy:"ifrs-full"},{unit:"shares"},{currency:"CAD"},{accession:"invalid"},
    {tag:"NetIncomeLoss"},{filed:"2026-06-29",accession:"0000000001-26-111112"}]) {
    const copy=structuredClone(packet);
    Object.assign(copy.history[1].evidence.revenue,edit);
    const line=tags(run(copy).years,"revenue");
    assert.equal(line.state,"Coverage gap");
    assert.equal(line.facts[0].value,null);
    assert.equal(line.facts[0].url,undefined);
  }
});
test("ratio inputs use retained years and positive denominators",()=>{
  const ratio=(p,name)=>run(p).years[0].calculations.find(r=>r.name===name).value;
  assert.equal(ratio(packet,"ROA"),12);
  assert.equal(ratio(packet,"Liabilities / assets"),25);
  assert.equal(ratio(packet,"Estimated ROIC"),null);
  const copy=structuredClone(packet);
  copy.history[0].values.assets=0;
  assert.equal(ratio(copy,"ROA"),null);
});
test("FCF requires a nonnegative PP&E payment without changing the tagged amount",()=>{
  for (const [payment,expected] of [[-149900000,null],[0,567400000],[149900000,417500000],[undefined,null]]) {
    const year=sample(2025);
    const receipt=year.evidence.revenue;
    year.values.operating_cash=567400000;
    year.evidence.operating_cash={...receipt,tag:"NetCashProvidedByUsedInOperatingActivities"};
    year.values.capex=payment;
    year.evidence.capex={...receipt,tag:"PaymentsToAcquirePropertyPlantAndEquipment"};
    const result=run({...packet,history:[year]}).years[0];
    assert.equal(result.calculations.find(c=>c.name==="Free cash flow").value,expected);
    const line=result.lines.find(r=>r.key==="capex");
    assert.equal(line.value,payment??null);
    if (payment!==undefined) assert.equal(line.accession,receipt.accession);
  }
});

test("DuPont inputs reconstruct returns without quotes, unmatched years or mixed filings",()=>{
  const copy=structuredClone(packet);
  const [open,end]=copy.history;
  for (const r of copy.history) r.evidence.equity={...r.evidence.assets,tag:"StockholdersEquity"};
  Object.assign(open.values,{equity:40,assets:80});
  Object.assign(end.values,{equity:60,assets:120,revenue:200});
  const returns=(p=copy,cutoff)=>drivers(run(p,cutoff).years);
  const d=returns()[0];
  assert.equal(d.margin,6);
  assert.equal(d.turnover,2);
  assert.equal(d.multiplier,2);
  assert.equal(d.roa,12);
  assert.equal(d.roe,24);
  assert.equal(d.inputs.length,6);
  assert.equal(d.inputs[5].period,"2025-06-30");
  assert.match(d.inputs[5].url,/0000000001-25-123456-index.htm$/);
  assert.match(returns()[1].reason,/opening year/);
  assert.equal(returns(copy,"2026-07-31")[0].inputs.length,0);
  assert.equal(returns(copy,"2026-08-01")[0].roe,24);
  assert.equal(returns(copy,"2025-07-31").length,0);
  end.values.net_income=0;
  assert.equal(returns()[0].roe,0);
  end.values.net_income=-12;
  assert.equal(returns()[0].roe,-24);
  for(const [key,value] of [["assets",0],["equity",-2],["revenue",0],["net_income",null]]) {
    const changed=structuredClone(copy);
    changed.history[1].values[key]=value;
    assert.equal(returns(changed)[0].inputs.length,0);
    assert.equal(returns(changed)[0].roe,undefined);
  }
  open.evidence.equity.accession="0000000001-25-000001";
  assert.match(returns()[0].reason,/Different filings/);
  open.evidence.equity.unit="shares";
  assert.match(returns()[0].reason,/Incomplete/);
});

test("long-term debt requires both portions and preserves independent cash and equity checks",()=>{
  const copy=structuredClone(packet);
  const [prior,current]=copy.history;
  for(const h of copy.history) {
    Object.assign(h.values,{debt_current:2,debt_noncurrent:18,cash:12,equity:40});
    for(const [key,tag] of Object.entries({debt_current:"LongTermDebtCurrent",debt_noncurrent:"LongTermDebtNoncurrent",
        cash:"CashAndCashEquivalentsAtCarryingValue",equity:"StockholdersEquity"}))
      h.evidence[key]={...h.evidence.assets,tag};
  }
  current.values.debt_current=6;
  const first=(p=copy)=>debt(run(p).years)[0];
  assert.equal(first().total,24);
  assert.equal(first().change,4);
  assert.equal(first().afterCash,12);
  assert.equal(first().multiple,0.6);
  assert.equal(first().inputs.length,4);
  assert.equal(debt(run(copy,"2026-07-31").years)[0].change,null);
  assert.equal(debt(run(copy,"2025-07-31").years).length,0);
  for(const patch of [{unit:"EUR"},{form:"10-Q"},{start:"2025-07-01"},{end:"2025-06-30"},
      {cik:"2"},{cik:["1"]},{tag:"Assets"},{filed:"2026-12-19",accession:"0000000001-26-111112"}]) {
    const altered=structuredClone(copy);
    Object.assign(altered.history[1].evidence.debt_current,patch);
    assert.equal(first(altered).inputs.length,0);
    assert.equal(first(altered).change,null);
  }
  current.values.cash=30;
  assert.equal(first().afterCash,-6);
  current.values.equity=0;
  assert.equal(first().multiple,null);
  current.evidence.cash.accession="0000000001-26-111111";
  assert.equal(first().afterCash,null);
  assert.equal(first().total,24);
  assert.equal(first().inputs.length,2);
  prior.values.debt_current=null;
  assert.equal(first().change,null);
  current.values.debt_current=0;
  assert.equal(first().total,18);
  current.values.debt_current=-1;
  assert.match(first().reason,/amounts/);
  current.values.debt_current=1;
  current.evidence.debt_current.accession="0000000001-26-111111";
  assert.match(first().reason,/different filings/);
  current.evidence.net_income.start="2025-07-01";
  current.evidence.revenue.start="2025-07-02";
  assert.match(drivers(run(copy).years)[0].reason,/duration/);
});

test("the Terminal retains the SEC producer's duration start when checking opening balances",()=>{
  const history=[sample(2026),sample(2025)];
  for(const period of history) {
    period.evidence.equity={...period.evidence.assets,tag:"StockholdersEquity"};
    Object.assign(period.values,{revenue:100,equity:60});
  }
  const current=history[0];
  current.period_starts={net_income:"2025-07-01",revenue:"2025-07-01"};
  const review=()=>drivers(run({...packet,history}).years)[0];
  assert.equal(review().roe,20);
  current.period_starts={net_income:"2025-07-03",revenue:"2025-07-03"};
  assert.match(review().reason,/Duration does not follow/);
  current.evidence.revenue.start="2025-07-01";
  assert.match(review().reason,/Incomplete inputs/);
});
