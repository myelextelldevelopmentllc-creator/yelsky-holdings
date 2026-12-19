const assert=require("node:assert/strict"),test=require("node:test"),vm=require("node:vm"),fs=require("node:fs");
const src=file=>fs.readFileSync("research/"+file+".js","utf8");
const {runIssuerChecks:run,issuerCheckNames:names,issuerCheckBatch:batch}=vm.runInNewContext(
  src("fmp_research")+"\n"+src("scan")+";({runIssuerChecks,issuerCheckNames,issuerCheckBatch})");
const all=Object.keys(names),before="2026-12-19",acc="0001234567-26-000111";
const filing="https://www.sec.gov/Archives/edgar/data/1/000123456726000111/"+acc+"-index.htm";
const sample={
  ticker:"TEST",cik:"0000000001",category:"bank_or_broker",period_end:"2026-06-30",
  metrics:{revenue:100,operating_income:10,cost_of_revenue:60,current_assets:8,current_liabilities:10,
    equity:14,assets:80,net_income:12,operating_cash:9,debt_current:20,debt_noncurrent:80,capex:0,free_cash_flow:9},
  reported_shares:{shares:2345,shares_date:"2026-10-22",shares_filed:"2026-10-28",accession:acc,filing_url:filing},
  event_evidence:[{form:"8-K",accession:acc,filing_date:"2026-11-01"},
    {form:"8-K/A",accession:"0001234567-26-000112",filing_date:before}],
  evidence:Object.fromEntries(Object.entries({revenue:"Revenues",operating_income:"OperatingIncomeLoss",
    cost_of_revenue:"CostOfRevenue",current_assets:"AssetsCurrent",current_liabilities:"LiabilitiesCurrent",
    equity:"StockholdersEquity",assets:"Assets",operating_cash:"NetCashProvidedByUsedInOperatingActivities",
    net_income:"NetIncomeLoss",capex:"PaymentsToAcquirePropertyPlantAndEquipment",
    debt_current:"LongTermDebtCurrent",debt_noncurrent:"LongTermDebtNoncurrent"})
    .map(([k,tag])=>[k,{tag,filed:"2026-07-30",accession:"0001234567-26-000101"}]))
};
const snapshot={rows:[sample],sec_issuers:1,snapshot_id:"a".repeat(64),as_of:before};
const one=(id,row=sample,date=before)=>run({...snapshot,rows:[row]},"1",date,[id],5).checks[0];
test("bounded registry rejects unsupported invocations and ambiguous identities",()=>{
  for (const roles of [[],["__proto__"],["equity","equity"],["private"],new Array(1),[{}],"all"])
    assert.throws(()=>run(snapshot,"TEST",before,roles,1),/Unsupported/);
  for(const shock of [-1,Infinity,"5",0]) assert.throws(()=>run(snapshot,"TEST",before,all,shock));
  for(const date of ["2026-02-29","2026-12-20",""]) assert.throws(()=>run(snapshot,"1",date,all,1));
  for(const edit of [{snapshot_id:"bad"},{sec_issuers:0},{rows:[sample,sample]},{rows:[]}])
    assert.throws(()=>run({...snapshot,...edit},"TEST",before,all,1));
  assert.throws(()=>run(snapshot,"TES",before,all,5));
});
test("nine separate outcomes, source attribution and explicit scenarios without mutation",()=>{
  const original=structuredClone(snapshot);
  const record=run(snapshot," test ",before,all,5);
  assert.equal(record.checks.length,9);
  assert.deepEqual(Array.from(record.checks,c=>c.value),[2345,1,10,-2,7,-3,17.5,"2026-11-01",9]);
  assert.equal(record.checks[0].inputs[0].url,filing);
  assert.equal(record.checks[1].state,"Scenario");
  assert.equal(record.checks[4].state,"Scenario");
  assert.equal(record.checks[8].state,"Reconciled");
  assert.deepEqual(snapshot,original);
});
test("exclusive dates, URL identity, units, tag mismatch and cross-filing arithmetic",()=>{
  assert.equal(one("equity",sample,"2026-10-28").value,null);
  assert.equal(one("equity",sample,"2026-10-29").value,2345);
  assert.equal(one("news",sample,"2026-11-01").value,null);
  assert.equal(one("risk",sample,"2026-07-30").value,null);
  for (const patch of [{shares_date:"2026-10-29"},{filing_url:filing+"?extra"},{unit:"USD"},{shares:-3}])
    assert.equal(one("equity",{...sample,reported_shares:{...sample.reported_shares,...patch}}).value,null);
  for (const patch of [{unit:"shares"},{taxonomy:"ifrs-full"},{filed:"2026-06-29"},{tag:"Assets"},
      {cik:"0000000002"},{currency:"CAD"},{filed:"2026-07-31"},{accession:acc}]) {
    const row=structuredClone(sample);
    Object.assign(row.evidence.revenue,patch);
    assert.equal(one("quant",row).value,null);
    assert.equal(one("forensic",row).value,-3);
  }
});
test("missing facts, zero denominators, negative signed receipts and mismatched FCF",()=>{
  const edit=values=>({...sample,metrics:{...sample.metrics,...values}});
  assert.equal(one("banking",{...sample,category:"operating"}).value,null);
  assert.equal(one("quant",edit({revenue:0})).value,null);
  assert.equal(one("quant",edit({operating_income:0})).value,0);
  assert.equal(one("supply",edit({cost_of_revenue:undefined})).state,"Unavailable");
  assert.equal(one("audit",edit({capex:-1,free_cash_flow:10})).state,"Withheld");
  assert.equal(one("audit",edit({free_cash_flow:8})).value,null);
  assert.equal(one("audit",edit({free_cash_flow:0,capex:9})).value,0);
});
test("an isolated failure cannot leak raw errors, unrelated fields or disable independent checks",()=>{
  const row={...sample,get reported_shares(){throw Error("PRIVATE SENTINEL");},
    get model(){throw Error("unexpected access");},note:"PRIVATE SENTINEL",event_evidence:[]};
  const result=run({...snapshot,rows:[row]},"1",before,["equity","news","risk"],5);
  assert.equal(result.checks[0].state,"Failed");
  assert.equal(result.checks[1].state,"Unavailable");
  assert.equal(result.checks[2].value,-2);
  assert(!JSON.stringify(result).includes("SENTINEL"));
});

test("annual inputs reject conflicting form, period and link even when values reconcile",()=>{
  const audit=extra=>one("audit",{...sample,evidence:{...sample.evidence,capex:{...sample.evidence.capex,...extra}}});
  const url=one("audit").inputs[1].url;
  for (const data of [{form:"10-Q"},{end:"2026-03-31"},{source_url:url+"?extra"},{source_url:filing}]) {
    const c=audit(data);
    assert.equal(c.state,"Unavailable");
    assert.equal(c.value,null);
    assert.equal(c.inputs.length,1);
  }
  assert.equal(audit({end:sample.period_end,form:"10-K/A",source_url:url+"l"}).value,9);
});
test("listing batches isolate gaps, deduplicate aliases, preserve order and omit private fields",()=>{
  const other={...sample,cik:"0000000002",ticker:"ALT",note:"SENTINEL",reported_shares:null};
  const data={...snapshot,rows:[sample,other]};
  const result=batch(data,"test, 1,ALT,UNKNOWN",before,["equity","quant"],1);
  assert.equal(result.records.length,2);
  assert.equal(result.records[0].checks[0].inputs[0].url,filing);
  assert.equal(result.records[1].checks[0].state,"Unavailable");
  assert.equal(result.records[1].checks[1].value,10);
  assert.deepEqual(Array.from(result.skipped,s=>s.position),[2,4]);
  assert(!JSON.stringify(result).includes("UNKNOWN"));
  assert(!JSON.stringify(result).includes("SENTINEL"));
  assert.equal(batch(data,"ALT,1","2026-10-28",["equity"],5).records[1].checks[0].value,null);
  for(const query of ["",",ALT","TEST,,1","TEST, X Y","1,".repeat(25)+"1","UNKNOWN,OTHER"])
    assert.throws(()=>batch(data,query,before,all,1));
  assert.throws(()=>batch(data,"1,ALT",before,["unknown"],5));
  assert.throws(()=>batch(data,"1,ALT","2026-12-20",all,5));
  const dupe={...data,rows:[sample,{...sample,ticker:"TWO"},other]};
  const review=batch(dupe,"1,TWO,ALT",before,["quant"],5);
  assert.equal(review.records.length,2);
  assert.equal(review.skipped[0].position,1);
  assert.match(review.skipped[0].reason,/Multiple/);
});
