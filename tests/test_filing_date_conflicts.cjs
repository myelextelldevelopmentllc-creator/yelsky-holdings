// Actual Microsoft disclosures plus deliberately altered controls.
const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");
const code=["fmp_research","valuation","terminal"].map(name=>
  readFileSync("research/"+name+".js","utf8")).join("\n");
const cik="0000789019", acc="0001193125-26-323660", pub="2026-07-29", period="2026-06-30";
const sales={accession:acc,filed:pub,tag:"RevenueFromContractWithCustomerExcludingAssessedTax"};
const assets={...sales,tag:"Assets"};
const shares={accession:"0001193125-26-436133",shares:7426194552,shares_filed:"2026-10-28",
  shares_date:"2026-10-22",filing_url:"https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm"};
function issuer() {
  return {ticker:"MSFT",cik,period_end:period,evidence:{revenue:{...sales},assets:{...assets}},
    metrics:{revenue:331839000000,assets:758376000000},reported_shares:{...shares},
    selection:{values:{operating_margin:155237/331839}},screens:{quality:{score:76.2,rank:56}},
    event_evidence:[{accession:acc,filing_date:pub},{accession:shares.accession,filing_date:shares.shares_filed}]};
}
function history(r) {
  return {cik,period_end:r.period_end,values:{...r.metrics},evidence:structuredClone(r.evidence)};
}
function inspect(...rows) {
  const report={as_of:"2026-12-25",snapshot_id:"date-check",sec_issuers:1,rows};
  return vm.runInNewContext(code+";({comparedFilings,filingDateConflicts,terminalAnnualHistory,annualReceipts,publishedAnnualFacts,consistentFilingHistory})",{report,TextEncoder});
}
test("clean archive, cutoff before filing and independently dated share count",()=>{
  const r=issuer(), packet=[history(r)], a=inspect(r);
  assert.equal(a.publishedAnnualFacts(packet,cik,pub).size,0);
  assert.equal(a.publishedAnnualFacts(packet,cik,"2026-07-30").get(period+"/revenue").value,331839000000);
  assert.equal(a.terminalAnnualHistory(packet,cik)[0].values.assets,758376000000);
  assert.equal(r.reported_shares.shares,7426194552);
  assert.equal(r.metrics.revenue,331839000000);
  assert.equal(r.screens.quality.score,76.2);
});
test("one inconsistent date invalidates the entire accession, including unselected facts",()=>{
  const r=issuer();
  r.evidence.revenue.filed="2026-07-01";
  const packet=[history(r)], archived=JSON.stringify(packet), evidence=r.evidence, original=r.metrics;
  const a=inspect(r);
  for(const cutoff of ["2026-07-02","2026-12-25"]) {
    assert.equal(a.publishedAnnualFacts(packet,cik,cutoff).size,0);
    const y=a.annualReceipts({cik,history:packet},cutoff)[0];
    assert.ok(y.lines.every(l=>l.value===null && !l.url));
  }
  assert.equal(a.terminalAnnualHistory(packet,cik)[0].values.revenue,null);
  assert.equal(r.metrics.revenue,null);
  assert.equal(r.metrics.assets,null);
  assert.equal(r.screens.quality.score,76.2);
  assert.equal(r.selection.values.operating_margin,null);
  assert.equal(r.event_evidence.length,1);
  assert.equal(r.reported_shares.filing_url,shares.filing_url);
  assert.equal(r.filing_date_conflict,true);
  assert.equal(JSON.stringify(packet),archived);
  assert.equal(evidence.revenue.filed,"2026-07-01");
  assert.equal(original.assets,758376000000);
});
test("filing identities span share classes, prior periods, future periods and aliases",()=>{
  for(const field of ["filed","filing_date","filingDate","filed_date","filedDate","shares_filed","sharesFiled"]) {
    const r=issuer(), second={ticker:"TEST",cik,metrics:{},event_evidence:[{accession:acc,[field]:"2026-12-29"}]};
    const a=inspect(second,r);
    assert.equal(r.metrics.revenue,null,field);
    assert.equal(second.event_evidence.length,0);
    const older={evidence:{cash:{accession:acc,[field]:"2026-07-01"}}};
    assert.ok(a.filingDateConflicts([older,issuer()]).has(acc));
  }
});
test("conflicting shares, quarter and trailing inputs do not displace other filings",()=>{
  const r=issuer(), q={accession:shares.accession,filed:"2026-10-28"};
  r.quarterly_filing={...q,status:"available",other_observations:[{...q,filed:"2026-10-26"}]};
  r.trailing={status:"available",evidence:{current:[q]}};
  r.market_cap_provenance={...shares,estimated:true};
  inspect(r);
  assert.equal(r.quarterly_filing.status,"unavailable");
  assert.equal(r.reported_shares,null);
  assert.equal(r.market_cap_provenance,null);
  assert.equal(r.trailing.status,"unavailable");
  assert.equal(r.metrics.revenue,331839000000);
  assert.equal(r.event_evidence[0].accession,acc);
});
test("late history cannot contradict the directory, contaminate a retry or block an amendment",()=>{
  const r=issuer(), p=history(r), a=inspect(r);
  const other=structuredClone(p);
  for(const item of Object.values(other.evidence)) item.filed="2026-07-01";
  assert.equal(a.consistentFilingHistory(r,[other])[0].values.revenue,null);
  assert.equal(a.publishedAnnualFacts([other],cik,"2026-07-02").size,0);
  assert.equal(a.publishedAnnualFacts([p],cik,"2026-07-30").size,2);
  const amendment="0000789019-26-990099";
  other.evidence.assets={...assets,accession:amendment,form:"10-K/A",filed:"2026-08-19"};
  const held=a.consistentFilingHistory(r,[other])[0];
  assert.equal(held.values.revenue,null);
  assert.equal(held.evidence.assets.accession,amendment);
  assert.equal(held.values.assets,p.values.assets);
  assert.equal(r.metrics.revenue,331839000000);
});
test("later period and unselected review evidence are checked before projection",()=>{
  const r=issuer(), p=history(r);
  const late={period_end:"2026-12-31",evidence:{assets:{...assets,filed:"2027-02-19"}}};
  const a=inspect();
  assert.equal(a.publishedAnnualFacts([p,late],cik,"2026-08-01").size,0);
  p.revenue_review={observations:[{...sales,filed:"2026-07-20"}]};
  assert.equal(a.annualReceipts({history:[p],cik},"2026-08-01")[0].lines.find(l=>l.key==="revenue").value,null);
  assert.equal(a.consistentFilingHistory(r,[p])[0].revenue_review,undefined);
});
test("comparison reconciles both older packets before rewind and restores the original after removal",()=>{
  const r=issuer(), a=inspect(r), w={ticker:"WMT",cik:"0000104169"};
  const older="0000950170-25-100235", separate="0000104169-25-000021";
  const period=(end,filed,value,accession)=>({period_end:end,values:{current_assets:value},
    evidence:{current_assets:{accession,filed,tag:"AssetsCurrent"}}});
  const left={issuer:r,packet:{history:[history(r),period("2025-06-30","2025-07-30",191131000000,older)]}};
  const right={issuer:w,packet:{history:[period("2025-01-31","2025-03-14",7,older)]}};
  const original=structuredClone(left);
  for(const order of [[left,right],[right,left]]) {
    const pair=a.comparedFilings(order);
    assert.equal(pair.held,true);
    for (const item of pair.entries) {
      const packet=item.packet.history;
      assert.equal(packet.at(-1).values.current_assets,null);
      assert.equal(packet.at(-1).evidence.current_assets,undefined);
      const results=a.publishedAnnualFacts(packet,item.issuer.cik,"2025-04-01");
      assert.equal(results.size,0);
      const plot=a.terminalAnnualHistory(packet,item.issuer.cik);
      assert.equal(plot.at(-1).values.current_assets,null);
    }
    assert.equal(pair.entries.find(e=>e.issuer.cik===cik).packet.history[0].values.revenue,331839000000);
  }
  assert.deepEqual(structuredClone(left),original);
  assert.equal(a.comparedFilings([left]).held,false);
  right.packet.history[0].evidence.current_assets.accession=separate;
  assert.equal(a.comparedFilings([left,right]).held,false);
  right.packet.history[0].evidence.current_assets.accession=older;
  right.packet.history[0].evidence.current_assets.filed="2025-07-30";
  // Co-filers can legitimately share an accession and a filing day.
  assert.equal(a.comparedFilings([left,right]).held,false);
});

test("the published comparison rejects contradictory amounts and suppresses excluded observations",()=>{
  const r=issuer(), h=history(r), a=inspect(r);
  for(const bad of [null,1,String(h.values.revenue)]) {
    h.evidence.revenue.value=bad;
    assert.throws(()=>a.publishedAnnualFacts([h],cik,"2026-12-25"),/Inconsistent annual receipt/);
  }
  h.evidence.revenue.value=h.values.revenue;
  assert.equal(a.publishedAnnualFacts([h],cik,"2026-12-25").size,2);
  h.annual_exclusions={revenue:"conflicting_annual_observations"};
  const facts=a.publishedAnnualFacts([h],cik,"2026-12-25");
  assert.equal(facts.size,1);
  assert.equal(facts.get(period+"/assets").value,758376000000);
});
