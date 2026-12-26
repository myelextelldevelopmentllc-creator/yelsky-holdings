"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const test = require("node:test");
const src = n => fs.readFileSync("research/" + n + ".js","utf8");
const digest = vm.runInNewContext([src("terminal").split("const publishedFilingDays=")[0],
  src("fmp_research"), src("brain").slice(src("brain").indexOf("function brainFilingDigest(")),
  "brainFilingDigest"].join("\n"));
const snapshot = {sec_issuers:1, snapshot_id:"control", as_of:"2026-12-25"};
const cik = "0000789019";
// Microsoft balance sheets. USD, June 30 annual and September 30 interim.
const annual = {tag:"Assets", filed:"2026-07-29", accession:"0001193125-26-323660", cik,
  end:"2026-06-30", value:758376000000, currency:"USD", unit:"USD", taxonomy:"us-gaap", form:"10-K"};
const quarter = {status:"available", form:"10-Q", period_end:"2026-09-30", filed:"2026-10-28",
  accession:"0001193125-26-436133"};
const fact = {key:"assets", tag:"Assets", basis:"point_in_time", value:779403000000, unit:"USD", start:null,
  end:quarter.period_end, filed:quarter.filed, accession:quarter.accession};
const record = () => ({cik, period_end:annual.end, evidence:{assets:{...annual}},
  metrics:{assets:annual.value}, quarterly_filing:{...quarter, facts:[{...fact}]}});
function check(patch=()=>{},day=snapshot.as_of) {
  const row=record();
  patch(row);
  const before=JSON.stringify(row), result=digest(row,snapshot,day,20);
  assert.equal(JSON.stringify(row),before);
  return result.rows[0];
}
test("MSFT balances preserve distinct dates, links and exclusive publication cutoffs",()=>{
  const row=check();
  assert.equal(row.delta,21027000000);
  for (const [field,src] of [["annual",annual],["interim",fact]]) {
    const root="https://www.sec.gov/Archives/edgar/data/789019/"+src.accession.replaceAll("-","")+"/";
    assert.equal(row[field].url,root+src.accession+"-index.htm");
    assert.equal(row[field].filed,src.filed);
    assert.equal(row[field].period,src.end);
    assert.equal(check(undefined,src.filed)[field],null);
  }
  assert.equal(check(undefined,"2026-10-29").delta,21027000000);
});
test("a conflicting annual filing date in share evidence cannot change the digest",()=>{
  const patch=r=>r.reported_shares={accession:annual.accession,filed:"2026-08-01"};
  assert.equal(check(patch).annual,null);
  assert.equal(check(patch).delta,null);
  assert.equal(check(patch).interim.value,fact.value);
  assert.equal(check().delta,21027000000);
});
test("inconsistent annual metadata, missing bound fields and exclusions do not become facts",()=>{
  for(const [key,bad] of Object.entries({end:fact.end,start:"2025-07-01",basis:"annual",form:"10-Q",cik:"0000320193",
      value:annual.value+1,taxonomy:"ifrs-full",currency:"JPY",unit:"shares",source_url:"https://example.invalid/"}))
    assert.equal(check(r=>r.evidence.assets[key]=bad).annual,null,key);
  for(const key of ["form","end","cik","unit","currency","taxonomy"])
    assert.equal(check(r=>delete r.evidence.assets[key]).annual,null,key);
  assert.equal(check(r=>r.annual_exclusions={assets:"disputed_value"}).annual,null);
  assert.equal(check(r=>r.period_starts={assets:"2025-07-01"}).annual,null);
  assert.equal(check(r=>r.metrics.assets++).annual,null);
});
test("interim receipt cannot substitute a different legal party, source or form",()=>{
  for(const bad of [{form:"10-K"},{cik:"0000320193"},{source_url:"https://example.invalid/"},{currency:"SGD"}]) {
    const row=check(r=>Object.assign(r.quarterly_filing.facts[0],bad));
    assert.equal(row.interim,null);
    assert.equal(row.annual.value,annual.value);
    assert.equal(row.delta,null);
  }
});

test("issuer, symbol, currency and competing balance controls leave valid unrelated periods intact",()=>{
  for (const patch of [
    q=>q.ticker="AAPL", q=>q.symbol="AAPL", q=>q.currency="EUR",
    q=>q.annual_exclusions={assets:"withdrawn"},
    q=>q.excluded_facts=[{key:"assets",reason:"conflicting_observations"}],
    q=>q.other_observations=[{...fact,value:1}], q=>q.comparative_facts=[{...fact,value:1}],
    q=>q.facts[0].symbol="AAPL", q=>delete q.facts[0].key,
    q=>q.other_observations={assets:fact}
  ]){
    const result=check(r=>{r.ticker="MSFT";patch(r.quarterly_filing);});
    assert.equal(result.interim,null,String(patch));
    assert.equal(result.delta,null);
    assert.equal(result.annual.value,annual.value);
  }
  assert.equal(check(r=>{r.ticker="MSFT";r.evidence.assets.ticker="AAPL";}).annual,null);
  assert.equal(check(r=>{delete r.evidence.assets.value;r.metrics.assets=1;}).annual,null);
  for(const patch of [
    q=>q.other_observations=[{...fact,end:"2025-09-30",value:1}],
    q=>q.excluded_facts=[{key:"assets",reason:"after_report_date"}],
    q=>q.facts[0].symbol=q.ticker="MSFT",
    q=>q.form=q.facts[0].form="10-Q/A"
  ]){
    assert.equal(check(r=>{r.ticker="MSFT";patch(r.quarterly_filing);}).delta,21027000000);
  }
});
test("one accession cannot describe an original and amendment at the same time",()=>{
  const r=record();
  for(const [key,tag,current,last] of [
    ["current_assets","AssetsCurrent",110,100],["current_liabilities","LiabilitiesCurrent",50,45]
  ]){
    r.metrics[key]=last;
    r.evidence[key]={...annual,key,tag,value:last};
    r.quarterly_filing.facts.push({...fact,key,tag,value:current});
  }
  const read=()=>digest(r,snapshot,snapshot.as_of,20);
  assert.equal(read().liquidity[2].delta,5);
  r.evidence.current_assets.form="10-K/A";
  assert.ok(read().liquidity.every(x=>x.delta===null));
  assert.equal(read().matched,0);
  for(const proof of Object.values(r.evidence))proof.form="10-K/A";
  assert.equal(read().liquidity[2].delta,5);
  r.quarterly_filing.facts[1].form="10-Q/A";
  assert.equal(read().matched,0);
});
test("a legacy issuer packet must corroborate the historical balance, date and receipt",()=>{
  const r=record();
  r.history_path="index-financials/"+cik+".json";
  r.quarterly_filing.cik=cik;
  r.evidence.assets={tag:annual.tag,filed:annual.filed,accession:annual.accession};
  const history={period_end:annual.end,values:{...r.metrics},evidence:structuredClone(r.evidence)};
  const doc={snapshot_id:snapshot.snapshot_id,as_of:snapshot.as_of,history:[history]};
  const go=(p,s=snapshot)=>digest(r,s,s.as_of,20,p).rows[0];
  assert.equal(go().annual,null);
  assert.equal(go(doc).delta,21027000000);
  for(const patch of [
    p=>p.snapshot_id="another report", p=>p.cik="0000320193",p=>p.as_of="2026-12-24",
    p=>p.history.push(history), p=>p.history[0].values.assets=1, p=>p.history[0].evidence.assets.filed=quarter.filed,
    p=>p.history[0].evidence.assets.accession="0000320193-26-000026",
    p=>p.history[0].evidence.assets.cik="0000320193",p=>p.history[0].evidence.assets.tag="Liabilities",
    p=>p.history[0].annual_exclusions={assets:"excluded"}
  ]){
    const p=structuredClone(doc);
    patch(p);
    assert.equal(go(p).annual,null,String(patch));
  }
  assert.equal(go(doc,{...snapshot,financial_history_root:"index-financials"}).annual,null);
  delete r.quarterly_filing.cik;
  assert.equal(go(doc).interim,null);
  r.evidence.assets.accession="0000320193-26-000026";
  r.metrics.assets=404548000000;
  assert.equal(go(doc).annual,null);
});

test("published packets cannot discard the issuer path or override the companion period",()=>{
  const s={...snapshot,row_chunks:["index-data/chunk-0.json"]};
  const r=record();
  r.ticker="MSFT";
  r.evidence.assets={tag:annual.tag,filed:annual.filed,accession:annual.accession};
  const packet={as_of:s.as_of,snapshot_id:s.snapshot_id,history:[{
    period_end:annual.end,values:{...r.metrics},evidence:structuredClone(r.evidence)
  }]};
  const compare=(p=packet)=>digest(r,s,s.as_of,20,p).rows[0];
  assert.equal(compare().annual,null);
  assert.equal(compare().interim,null);
  r.history_path="";
  assert.equal(compare().annual,null);
  r.history_path="index-financials/0000320193.json";
  assert.equal(compare().annual,null);
  r.history_path="index-financials/"+cik+".json";
  r.quarterly_filing.cik=cik;
  assert.equal(compare().delta,21027000000);
  for(const props of [{ticker:"AAPL"},{symbol:"AAPL"},{cik:"0000320193"}])
    assert.equal(compare({...packet,...props}).annual,null);
  for(const props of [{key:"liabilities"},{basis:"three_months"},{period_end:"2025-06-30"},
      {source_url:"https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm"},
      {form:"10-Q"},{currency:"EUR"},{start:"2025-01-01"}]){
    const alt=structuredClone(packet);
    Object.assign(alt.history[0].evidence.assets,props);
    assert.equal(compare(alt).annual,null,JSON.stringify(props));
  }
  r.evidence.assets.form="10-K";
  packet.history[0].evidence.assets.form="10-K/A";
  assert.equal(compare().annual,null);
  for (const bad of [{end:"2025-12-31"},{taxonomy:"ifrs-full"}])
    assert.equal(check(r=>Object.assign(r.quarterly_filing,bad)).interim,null);
});
