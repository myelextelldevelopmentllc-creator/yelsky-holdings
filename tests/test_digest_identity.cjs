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
