const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("research/terminal_shell.js","utf8");
const {destinations,match}=vm.runInNewContext(source+";({destinations:researchDestinations(),match:matchResearchDestination})");
const expected=[
  ["G20 peer","desk","country-cycle"],
  ["CET1","desk","bank-stress-history"],
  ["FDIC","desk","bank-credit-history"],
  ["BEA payments","desk","bea-payments"],
  ["ECB reference","desk","official-fx-reference"],
  ["FIFO","investments","investment-book"],
  ["H10 drawdown","risk","risk-history"],
  ["annual filing receipts","models","annual-receipts"],
  ["fiscal period bridge","models","period-bridge"],
  ["SEC model filing evidence","models","public-filing-desk"],
  ["segment recasts","models","reported-segment-results"]
];
for(const [query,route,id] of expected) {
  const items=match(destinations,query);
  assert.equal(items.length,1);
  const [item]=items;
  assert.equal(item.panel,id);
  assert.equal(item.route,route);
  assert.equal(item.tab,route==="investments"?route:null);
  assert.equal(match(destinations,item.label).length,1);
  assert.equal(match(destinations,"Where can I find "+query+"?")[0].panel,id);
  assert.equal(match(destinations.filter(x=>x.panel!==id),query).length,0);
}
assert.equal(match(destinations,"#arbitrary-hidden-id").length,0);
assert.equal(match(destinations,"H10").length,2);
assert.equal(match(destinations,"bank credit cycle")[0].panel,"bank-credit-history");
assert.equal(match(destinations,"CET1 annual filing").length,0);
console.log("Eleven scoped publication and risk destinations, missing panels and ambiguous terms passed.");
