const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {researchDestinations,matchResearchDestination}=vm.runInNewContext(
  fs.readFileSync("research/terminal_shell.js","utf8")+";({researchDestinations,matchResearchDestination})");
const entries=researchDestinations();
const ids=input=>Array.from(matchResearchDestination(entries,input), d=>d.panel);
assert.equal(entries.length,59);
assert.deepEqual(ids("balance of payments"),["bea-payments"]);
assert.deepEqual(ids("H10 paired"),["risk-history"]);
assert.deepEqual(ids("bank credit cycle"),["bank-credit-history"]);
assert.deepEqual(ids("soybean yield"),["crop-replay"]);
assert.deepEqual(ids("layoffs"),["disclosure-history"]);
assert.deepEqual(ids("restatements"),["restatement-receipts"]);
assert.deepEqual(ids("API Control Center"),["provider-status-summary"]);
assert.deepEqual(ids("Private connection settings"),["provider-status"]);
assert.equal(new Set(ids("")).size,entries.length);
for (const entry of entries) {
  assert.match(entry.panel,/^[a-z][a-z-]+$/);
  assert.ok(ids(entry.label).includes(entry.panel),entry.label);
  if (entry.route==="investments") assert.equal(entry.tab,"investments");
  else if (entry.route==="terminal") assert.equal(entry.tab,"charts");
  else if (entry.route==="brain") assert.equal(entry.tab,"brain");
  else assert.equal(entry.tab,null);
}
assert.deepEqual(ids("Where can I find the yield for bonds?"),["bond-study"]);
assert.deepEqual(ids("SHOW me volatility"),["option-risk"]);
assert.deepEqual(ids("pair devices"),["device-vault"]);
assert.deepEqual(ids("track ships"),["live-traffic"]);
assert.deepEqual(ids("interest ownership"),["interest-history"]);
assert.deepEqual(ids("how can I"),[]);
assert.deepEqual(ids("#private-feed-settings"),[]);
assert.deepEqual(ids("..."),[]);
assert.deepEqual(ids("x".repeat(1000)),[]);
for (const [query,panel] of [
  ["futures roll","derivative-contracts"],
  ["fund holdings","fund-disclosures"],
  ["bulk ticker","bulk-match"],
  ["identifier converter","identifier-desk"],
  ["WASDE wheat","release-analysis"],
  ["USDA sales","release-analysis"],
]) {
  assert.deepEqual(ids(query),[panel]);
  assert.equal(entries.find(x=>x.panel===panel).route,panel==="release-analysis"?"desk":"identity");
}
console.log("59 destinations, scoped routes, keywords, question matching and empty states passed");
