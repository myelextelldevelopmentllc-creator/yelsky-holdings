const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {decisionReport: build, decisionReportSheets: sheets} =
  vm.runInNewContext(fs.readFileSync("research/brain_decision.js", "utf8") +
    "\n;({decisionReport,decisionReportSheets})", {$: () => ({addEventListener() {}})});
const snapshot = {snapshot_id:"test", as_of:"2026-10-29", sec_issuers:1};
const accession = "0001193125-26-436133";
const index = "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/" + accession + "-index.htm";
const proof = {accession, filed:"2026-10-28", tag:"Revenues"};
const share = {shares:7426194552, shares_date:"2026-10-22", shares_filed:proof.filed,
  accession, filing_url:index};
const event = {form:"8-K", filing_date:"2026-10-28", accession:"0001193125-26-436149",
  primary_document:"https://invalid.example/PRIVATE"};
const issuer = {
  cik:"789019", ticker:"MSFT", name:"Synthetic", period_end:"2026-06-30",
  metrics:{revenue:0, net_income:-100, cash:Infinity, assets:200, equity:100},
  evidence:{revenue:proof, net_income:proof, cash:proof, assets:{...proof, filed:"2026-10-29"}},
  reported_shares:share, news:"PRIVATE", market_price:{close:101, source:"PRIVATE"},
  quarterly_filing:{status:"available", form:"10-Q", period_end:"2026-09-30", ...proof},
  event_evidence:[event, event, {...event, form:"S-4/A", accession:"0001193125-26-436139"},
    {...event, filing_date:"2026-10-29", accession:"0001193125-26-436145"},
    {...event, filing_date:"2026-06-29", accession:"0001193125-26-436146"},
    {...event, filing_date:"2026-09-31", accession:"0001193125-26-436147"},
    {...event, form:"OTHER", accession:"0001193125-26-436144"},
    {...event, accession:"javascript:alert()"}]
};
const report = build(issuer, snapshot);
assert.equal(report.count, 2);
assert.deepEqual(Array.from(report.facts, row => row[1]), [0, -100, 7426194552]);
assert.equal(report.facts.at(-1).at(-1), index);
assert.deepEqual(Array.from(report.events, row => row[1]), ["8-K", "S-4/A", "10-Q"]);
assert.match(report.events[1][2], /Amendment/);
assert(!JSON.stringify(sheets(report)).includes("PRIVATE"));
assert(sheets(report).every(s => s.rows.every(row => row.length === s.headers.length)));
assert.equal(build({...issuer, quarterly_filing:null}, snapshot).facts.at(-1).at(-1), index);
for (const filing_url of [null, "javascript:alert()", index.replace("789019","320193")]) {
  assert.equal(build({...issuer, reported_shares:{...share, filing_url}}, snapshot).facts.at(-1).at(-1), "");
}
const earlier = build(issuer, {...snapshot, as_of:"2026-10-28"});
assert.equal(earlier.facts.length + earlier.events.length, 0);
assert.equal(build({...issuer, cik:"../1"}, snapshot), null);
assert.equal(build(issuer, {...snapshot, as_of:"2026-02-29"}), null);
assert.equal(build(issuer, {...snapshot, sec_issuers:0}), null);
console.log("Issuer report cutoff, receipts, deduplication, missing fields and private data exclusions passed");
