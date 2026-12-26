"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const report={as_of:"2026-12-25",snapshot_id:"dec25",sec_issuers:4464,rows:[]};
const source=["valuation","terminal"].map(x=>fs.readFileSync("research/"+x+".js","utf8")).join("\n");
const api=vm.runInNewContext(source+";({periodBridge,matchedCashReceipts,guardAnnualCash,issuerAccounts,"+
  "interimModelEvidence})",{TextEncoder,report});
const keys=["operating_cash","capex"],tags=["NetCashProvidedByUsedInOperatingActivities",
  "PaymentsToAcquirePropertyPlantAndEquipment"];
// USD from the 10-K and the two columns of the 10-Q. See TRAILING_STATEMENT_SCOPE.md.
const originals={
  KPLT:["0001785424","2025-12-31","2026-03-11","0001628280-26-016661",
    "2026-11-13","0001785424-26-000009",[-11933e3,34e3],[496767e3,21414e3],[492895e3,15330e3]],
  June:["0001785424","2025-12-31","2026-03-11","0001628280-26-016661",
    "2026-08-04","0001628280-26-052176",[-11933e3,34e3],[6133e3,24e3],[-3196e3,24e3]],
  TRLV1:["0001754195","2025-12-31","2026-02-26","0001754195-26-000019",
    "2026-05-07","0001754195-26-000032",[272821e3,44193e3],[55706e3,13484e3],[51129e3,20795e3]],
  TRLV2:["0001754195","2025-12-31","2026-02-26","0001754195-26-000019",
    "2026-08-07","0001754195-26-000069",[272821e3,44193e3],[108847e3,34495e3],[137224e3,36808e3]],
  TRLV:["0001754195","2025-12-31","2026-02-26","0001754195-26-000019",
    "2026-11-05","0001754195-26-000089",[272821e3,44193e3],[183268e3,63517e3],[213605e3,53408e3]],
  NBIX:["0000914475","2025-12-31","2026-02-11","0000914475-26-000007",
    "2026-11-02","0000914475-26-000054",[7827e5,340e5],[6774e5,285e5],[3943e5,364e5]],
  MSFT:["0000789019","2026-06-30","2026-07-29","0001193125-26-323660",
    "2026-10-28","0001193125-26-436133",[182935e6,115948e6],[58000e6,39367e6],[45057e6,19394e6]],
  MMM:["0000066740","2025-12-31","2026-02-03","0000066740-26-000014",
    "2026-10-20","0000066740-26-000311",[2306e6,910e6],[2046e6,704e6],[723e6,662e6]]
};
const index=(cik,a)=>"https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+a.replaceAll("-","")+"/"+a+"-index.html";
const next=d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10);
function fixture(ticker,full=false) {
  const [cik,period_end,fyFiled,fyAcc,filed,accession,fy,now,prior]=originals[ticker];
  const end=ticker==="TRLV1"?"2026-03-31":ticker==="June" || ticker==="TRLV2"?"2026-06-30":"2026-09-30";
  const priorEnd="2025"+end.slice(4);
  const start=next(period_end),first="2025"+start.slice(4);
  const basis=start==="2026-07-01" || ticker==="TRLV1"?"three_months":"year_to_date";
  const amounts=([operating_cash,capex])=>({operating_cash,capex,free_cash_flow:operating_cash-capex});
  const metrics=amounts(fy),evidence=Object.fromEntries(keys.map((key,i)=>
    [key,{filed:fyFiled,accession:fyAcc,tag:tags[i]}]));
  const sources=()=>tags.map(tag=>({tag,accession,filed}));
  const facts=(start,end,values)=>sources().map((item,i)=>({...item,key:keys[i],unit:"USD",
    basis,start,end,value:values[i]}));
  const q={form:"10-Q",status:"available",accession,filed,period_end:end,source_url:index(cik,accession),
    facts:facts(start,end,now)};
  const trailing={status:"available",period_end:end,annual_end:period_end,comparable_end:priorEnd,
    ...amounts(fy.map((v,i)=>v+now[i]-prior[i])),current_ytd_fcf:amounts(now).free_cash_flow,
    prior_ytd_fcf:amounts(prior).free_cash_flow,evidence:{current:sources(),prior:sources()}};
  const row={ticker,cik,period_end,history_path:"index-financials/"+cik+".json",metrics,evidence,
    trailing,quarterly_filing:q};
  if(full) {
    row.period_starts={operating_cash:first,capex:first};
    q.cik=cik;
    q.comparative_facts=facts(first,priorEnd,prior).map(f=>({...f,cik,taxonomy:"us-gaap",form:q.form}));
  }
  return row;
}
function accounts(row,cutoff=report.as_of) {
  const h={period_end:row.period_end,values:row.metrics,evidence:row.evidence,period_starts:row.period_starts};
  return api.issuerAccounts(row,{as_of:report.as_of,snapshot_id:report.snapshot_id,history:[h]},cutoff);
}
const bridge=(row,before=report.as_of)=>api.periodBridge(row,before);
const published=row=>api.interimModelEvidence(row)[0].rows[1][2].v;
test("Katapult annual and CCFI history never form a TTM amount, even with complete arithmetic",()=>{
  for (const full of [false,true]) {
    const r=fixture("KPLT",full),original=structuredClone(r),raw=r.trailing;
    assert.equal(raw.free_cash_flow,-14179000);
    assert.equal(raw.operating_cash,-8061000);
    assert.equal(raw.capex,6118000);
    assert.equal(raw.current_ytd_fcf,475353000);
    assert.equal(raw.prior_ytd_fcf,477565000);
    const b=bridge(r,"2026-11-14");
    assert.equal(b.ttm,null);
    assert.equal(b.derivedFCF,null);
    assert.equal(b.flows.length,0);
    assert.match(b.scope.note,/CCFI was the accounting acquirer/);
    assert.equal(b.lines.find(x=>x.key==="operating_cash").annual.value,-11933000);
    assert.equal(b.lines.find(x=>x.key==="capex").ytd.value,21414000);
    assert.equal(published(r),null);
    assert.equal(accounts(r).ttm,null);
    assert.equal(accounts(r,"2026-11-13").trailingScope,null);
    assert.throws(()=>bridge(r,"2026-11-13"),/cutoff/);
    assert.deepEqual(r,original);
    api.guardAnnualCash(r);
    assert.equal(r.trailing.reason,"accounting_acquirer_changed");
    for(const k of [...keys,"free_cash_flow"])assert.equal(r.trailing[k],null);
    assert.equal(r.metrics.free_cash_flow,-11967000);
    assert.deepEqual(raw,original.trailing);
    assert.equal(r.trailing.evidence,raw.evidence);
    assert.equal(accounts(r).trailingScope.sources[0].filed,"2026-03-11");
    assert.equal(accounts(r).trailingScope.sources[1].filed,"2026-11-13");
    const sections=api.interimModelEvidence(r);
    assert.equal(sections[0].rows[0][2].v,-11967000);
    assert.equal(sections[0].rows[1][2].v,null);
    assert.match(JSON.stringify(sections),/kplt-20260930.htm/);
    assert.doesNotMatch(JSON.stringify(sections),/-14179000/);
    assert.equal(bridge(r).flows.length,0);
    delete r.trailing;
    assert.equal(bridge(r).derivedFCF,null);
    assert.equal(bridge(r).flows.length,0);
  }
});
test("date and issuer boundaries survive a renamed ticker, a backdate and an unverified amendment",()=>{
  const june=fixture("June",true);
  june.ticker="KPLT";
  assert.throws(()=>bridge(june,"2026-08-04"),/cutoff/);
  for (const day of ["2026-08-05","2026-11-14"]) {
    const b=bridge(june,day);
    assert.equal(b.scope,null);
    assert.equal(b.ttm.fcf,-2638000);
    assert.equal(b.derivedFCF,-2638000);
  }
  const r=fixture("KPLT",true);
  r.ticker="DIFFERENT";
  assert.equal(bridge(r).scope.reason,"accounting_acquirer_changed");
  for (const change of [{filed:"2026-11-12"},{form:"10-Q/A",accession:"0001785424-26-000010"}]) {
    const copy=structuredClone(r),q=copy.quarterly_filing,t=copy.trailing;
    for(const x of [q,...q.facts,...q.comparative_facts,...t.evidence.current,...t.evidence.prior]) Object.assign(x,change);
    q.source_url=index(r.cik,q.accession);
    const b=bridge(copy,change.filed?"2026-11-13":report.as_of);
    assert.equal(b.scope.note,undefined);
    assert.equal(b.ttm,null);
    assert.equal(b.derivedFCF,null);
    assert.equal(b.flows.length,0);
  }
  const other=fixture("MSFT");
  other.ticker="KPLT";
  assert.equal(bridge(other).ttm.fcf,59957e6);
});
test("both verified SEC controls retain the dates, complete amounts and independent fiscal columns",()=>{
  for(const [ticker,cash,outlay,amount] of [["MSFT",195878,135921,59957],["MMM",3629,952,2677]]) {
    for (const full of [false,true]) {
      const r=fixture(ticker,full),filed=r.quarterly_filing.filed;
      assert.equal(accounts(r,filed).ttm,null);
      const result=bridge(r,next(filed));
      assert.equal(result.ttm.cash,cash*1e6);
      assert.equal(result.ttm.capex,outlay*1e6);
      assert.equal(result.ttm.fcf,amount*1e6);
      assert.equal(result.derivedFCF,full?amount*1e6:null);
      assert.equal(accounts(r,next(filed)).ttm.ttm.fcf,amount*1e6);
      assert.equal(api.matchedCashReceipts(r,filed),false);
      assert.equal(published(r),amount*1e6);
      api.guardAnnualCash(r);
      assert.equal(r.trailing.status,"available");
      assert.equal(r.trailing.free_cash_flow,amount*1e6);
    }
  }
});
test("a reported net cannot rescue contradictory component receipts, even after intake",()=>{
  for(const ticker of ["MSFT","MMM"]) for(const full of [false,true]) {
    const base=fixture(ticker,full);
    for(const edit of [
      t=>{t.operating_cash++;t.capex++;}, t=>{t.operating_cash++;t.prior_ytd_fcf--;t.free_cash_flow++;},
      t=>t.comparable_end="2025-09-29", t=>t.unit="EUR", t=>t.cik=null,
      (t,q)=>{delete q.cik;delete q.source_url;},
      (t,q)=>{q.facts[0].value++;q.facts[1].value++;},
      (t,q)=>{q.facts[1].value++;t.capex++;t.free_cash_flow--;t.current_ytd_fcf--;},
      ...["current","prior"].flatMap(role=>[{value:1},{value:null},{key:"capex"},{cik:null},
        {symbol:"AAPL"},{source_url:"https://example.invalid/"},{period_end:"2025-09-29"},
        {basis:"point_in_time"},{form:"10-Q/A"},{currency:"EUR"},{taxonomy:"dei"},{unit:"shares"}]
        .map(fields=>t=>Object.assign(t.evidence[role][0],fields))),
      ...(full?[(t,q)=>q.comparative_facts[0].value++,
        (t,q)=>q.comparative_facts.forEach(r=>r.end="2025-09-29"),
        (t,q)=>q.comparative_facts[0].source_url="https://example.invalid/",
        (t,q)=>q.comparative_facts.push(q.comparative_facts[1]),(t,q)=>q.comparative_facts=[]]:[])
    ]) {
      const r=structuredClone(base);
      edit(r.trailing,r.quarterly_filing);
      assert.equal(api.matchedCashReceipts(r,report.as_of),false,String(edit));
      assert.equal(published(r),null,String(edit));
      assert.equal(bridge(r).ttm,null);
      assert.equal(bridge(r).derivedFCF,null);
      api.guardAnnualCash(r);
      assert.equal(r.trailing.status,"unavailable");
      assert.equal(bridge(r).derivedFCF,null);
      assert.equal(bridge(r).flows.length,0);
      assert.equal(accounts(r).ttm,null);
    }
  }
});

function enriched(ticker) {
  const r=fixture(ticker,true),q=r.quarterly_filing,t=r.trailing;
  const attach=list=>list.map(({tag,accession,filed,start,end,value})=>
    ({tag,accession,filed,start,end,value,cik:r.cik,form:q.form,unit:"USD",currency:"USD",taxonomy:"us-gaap"}));
  t.evidence={current:attach(q.facts),prior:attach(q.comparative_facts)};
  return r;
}

test("the fresh publication can withhold a crossing while keeping eligible interim outlays and notes",()=>{
  const r=enriched("KPLT");
  Object.assign(r.trailing,{status:"unavailable",reason:"accounting_acquirer_changed",
    operating_cash:null,capex:null,free_cash_flow:null});
  const original=structuredClone(r.trailing);
  api.guardAnnualCash(r);
  assert.deepEqual(r.trailing,original);
  assert.equal(r.trailing.evidence.prior[1].value,15330000);
  assert.equal(accounts(r,"2026-11-13").trailingScope,null);
  assert.equal(accounts(r,"2026-11-14").trailingScope.reason,"accounting_acquirer_changed");
  assert.equal(bridge(r).derivedFCF,null);
  assert.match(JSON.stringify(api.interimModelEvidence(r)),/CCFI was the accounting acquirer/);
  for(const [ticker,fcf] of [["MSFT",59957e6],["MMM",2677e6]]) {
    const fresh=enriched(ticker);
    assert.equal(published(fresh),fcf);
    assert.equal(bridge(fresh).derivedFCF,fcf);
    assert.equal(accounts(fresh).ttm.ttm.fcf,fcf);
    fresh.trailing.evidence.prior.forEach(x=>x.value++);
    assert.equal(published(fresh),null);
    assert.equal(bridge(fresh).derivedFCF,null);
    assert.equal(accounts(fresh).ttm,null);
  }
});

test("an older TTM can use a comparative from a newer filing without borrowing the later current period",()=>{
  // AMRC 2026 10-Q reclassified the 2025 sale of investment tax credits.
  // The archived TTM ends in September 2025. Filing links are in the scope note.
  const cik="0001488139",annual="0001488139-25-000018",current="0001628280-26-072337";
  const receipts=(accession,filed)=>tags.map(tag=>({tag,accession,filed}));
  const latest=receipts(current,"2026-11-09"),prior=receipts("0001628280-25-048545","2025-11-04");
  const fy=receipts(annual,"2025-02-28");
  const q={status:"available",form:"10-Q",filed:latest[0].filed,accession:current,period_end:"2026-09-30",
    source_url:index(cik,current),facts:latest.map((x,i)=>({...x,key:keys[i],basis:"year_to_date",unit:"USD",
      start:"2026-01-01",end:"2026-09-30",value:i?2052e3:-60251e3}))};
  const r={ticker:"AMRC",cik,period_end:"2024-12-31",quarterly_filing:q,
    metrics:{operating_cash:117598e3,capex:4291e3,free_cash_flow:113307e3},
    evidence:{operating_cash:fy[0],capex:fy[1]},trailing:{status:"available",
      period_end:"2025-09-30",annual_end:"2024-12-31",comparable_end:"2024-09-30",
      operating_cash:51699e3,capex:1455e3,free_cash_flow:50244e3,current_ytd_fcf:33106e3,
      prior_ytd_fcf:96169e3,evidence:{current:latest,prior}}};
  assert.equal(bridge(r).ttm,null);
  assert.equal(api.matchedCashReceipts(r,"2026-11-09"),false);
  assert.equal(api.matchedCashReceipts(r,"2026-11-10"),true);
  assert.equal(published(r),50244e3);
  assert.equal(api.interimModelEvidence(r)[0].rows[1][1],"2025-09-30");
  for (const [role,amounts] of [["current",[33323e3,217e3]],["prior",[99222e3,3053e3]]])
    r.trailing.evidence[role].forEach((x,i)=>x.value=amounts[i]);
  assert.equal(published(r),50244e3);
  for(const edit of [x=>x.trailing.evidence.prior[0].value++,x=>x.trailing.evidence.prior[1].value++,
    x=>x.trailing.evidence.current.forEach(y=>y.value++),x=>x.quarterly_filing.filed="2026-11-08",
    x=>x.evidence.capex.accession=current,x=>x.quarterly_filing.cik="66740"]) {
    const copy=structuredClone(r);
    edit(copy);
    assert.equal(published(copy),null,String(edit));
  }
});

test("Trulieve’s changed payment scope leaves independent operating cash visible in all three periods",()=>{
  for(const [id,cash,total] of [["TRLV1",277398e3,"20,795"],["TRLV2",244444e3,"36,808"],["TRLV",242484e3,"53,408"]]) {
    for(const form of ["legacy","complete","withheld"]) {
      const r=form==="legacy"?fixture(id):enriched(id),q=r.quarterly_filing;
      r.ticker="TRLV";
      if (form==="withheld") Object.assign(r.trailing,{status:"unavailable",reason:"changed_payment_scope",
        capex:null,free_cash_flow:null,current_ytd_fcf:null,prior_ytd_fcf:null});
      const raw=r.trailing,original=structuredClone(raw);
      assert.equal(accounts(r,q.filed).trailingScope,null);
      assert.throws(()=>bridge(r,q.filed),/cutoff/);
      const b=bridge(r,next(q.filed));
      assert.equal(b.scope.reason,"changed_payment_scope");
      assert.match(b.scope.note,new RegExp(total));
      assert.equal(b.scope.note.includes("Harvest"),id!=="TRLV1");
      assert.equal(b.scope.sources[2].filed,q.filed);
      assert.equal(b.scope.sources[2].accession,q.accession);
      assert.equal(b.ttm,null);
      assert.equal(b.derivedFCF,null);
      assert.equal(b.operatingCash,cash);
      assert.equal(b.flows.some(f=>f.key==="capex"),false);
      if (form!=="legacy") assert.equal(b.flows.find(f=>f.key==="operating_cash").value,cash);
      assert.equal(published(r),null);
      assert.equal(accounts(r,next(q.filed)).operatingCash,cash);
      api.guardAnnualCash(r);
      assert.deepEqual(raw,original);
      assert.equal(r.metrics.free_cash_flow,228628e3);
      assert.equal(r.trailing.reason,"changed_payment_scope");
      assert.equal(r.trailing.operating_cash,cash);
      for(const key of ["capex","free_cash_flow","current_ytd_fcf","prior_ytd_fcf"]) assert.equal(r.trailing[key],null);
      assert.equal(bridge(r).operatingCash,cash);
      assert.equal(accounts(r).operatingCash,cash);
      const sheets=api.interimModelEvidence(r);
      assert.equal(sheets[0].rows[2][2].v,cash);
      assert.equal(sheets[1].rows[2][2],q.accession);
      assert.equal(sheets[1].rows[2][3],b.scope.sources[2].url);
    }
  }
});

test("unsupported claims cannot reactivate Trulieve payments or substitute unverified operating cash",()=>{
  for(const edit of [
    r=>r.trailing.operating_cash++,r=>r.trailing.evidence.current[0].value++,
    r=>r.trailing.evidence.prior[0].cik=914475,r=>r.trailing.evidence.prior[0].source_url="invalid",
    r=>r.trailing.evidence.current[0].unit="EUR",r=>r.trailing.evidence.prior[0].start="2025-01-02",
    r=>r.trailing.evidence.prior.push(r.trailing.evidence.prior[0]),
    r=>r.quarterly_filing.comparative_facts[0].value++,r=>r.quarterly_filing.facts[0].value++,
    r=>r.evidence.operating_cash.filed="2026-02-25",r=>r.metrics.operating_cash++,
    r=>r.quarterly_filing.comparative_facts=[]
  ]) {
    const r=enriched("TRLV");edit(r);
    const view=bridge(r);
    assert.equal(view.ttm,null);
    assert.equal(view.derivedFCF,null);
    assert.equal(view.operatingCash,null,String(edit));
    assert.equal(view.flows.length,0);
    api.guardAnnualCash(r);
    assert.equal(r.trailing.operating_cash,null);
  }
  const r=enriched("TRLV");
  r.quarterly_filing.comparative_facts[1].value++;
  r.trailing.evidence.current[1].value++;
  assert.equal(bridge(r).operatingCash,242484e3);
  assert.equal(bridge(r).derivedFCF,null);
  delete r.trailing;
  assert.equal(bridge(r).operatingCash,242484e3);
  assert.equal(bridge(r).flows.length,1);
});

test("NBIX keeps a supported comparison despite an unusual residual quarter",()=>{
  for(const r of [fixture("NBIX"),enriched("NBIX")]) {
    r.ticker="TRLV";
    assert.ok(r.metrics.capex<364e5);
    assert.equal(bridge(r).scope,null);
    assert.equal(bridge(r).ttm.fcf,10397e5);
    assert.equal(accounts(r).ttm.ttm.fcf,10397e5);
    api.guardAnnualCash(r);
    assert.equal(r.trailing.status,"available");
    assert.equal(r.trailing.operating_cash,10658e5);
    assert.equal(r.trailing.capex,261e5);
    assert.equal(published(r),10397e5);
  }
});
