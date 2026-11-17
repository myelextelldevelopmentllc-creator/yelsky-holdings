const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const c = vm.createContext({ console, TextEncoder, Uint8Array, DataView });
vm.runInContext(
  fs.readFileSync("research/workbench.js", "utf8") +
    "\n" +
    fs.readFileSync("research/model_suite.js", "utf8") +
    "\n" +
    fs.readFileSync("research/valuation.js", "utf8") +
    "\n" +
    fs.readFileSync("research/funnel.js", "utf8") +
    "\n" +
    fs.readFileSync("research/scan.js", "utf8"),
  c,
);
const b = {
  revenue: 1000,
  cash: 100,
  working_assets: 200,
  ppe: 300,
  other_assets: 100,
  payables: 100,
  debt: 200,
  other_liabilities: 50,
  equity: 350,
};
const a = {
  years: 5,
  growth: 0.05,
  gross_margin: 0.4,
  opex_ratio: 0.2,
  da_ratio: 0.03,
  capex_ratio: 0.04,
  working_assets_ratio: 0.2,
  payables_ratio: 0.1,
  interest_rate: 0.06,
  tax_rate: 0.25,
  payout: 0.2,
  annual_repayment: 20,
};
const before = JSON.stringify(b),
  periods = c.threeStatementModel(b, a);
let prev = b;
for (const p of periods) {
  assert.ok(Math.abs(p.check) < 1e-8);
  assert.ok(Math.abs(p.cash - (prev.cash + p.cfo + p.cfi + p.cff)) < 1e-8);
  assert.ok(Math.abs(p.debt - (prev.debt + p.draw - p.repayment)) < 1e-8);
  assert.ok(
    Math.abs(p.equity - (prev.equity + p.net_income - p.dividends)) < 1e-8,
  );
  assert.ok(p.repayment <= prev.debt);
  prev = p;
}
assert.equal(JSON.stringify(b), before);
assert.throws(() => c.threeStatementModel({ ...b, cash: null }, a));
assert.throws(() => c.threeStatementModel({ ...b, equity: 999 }, a));
assert.throws(() => c.threeStatementModel(b, { ...a, years: 1.5 }));
const distress = c.threeStatementModel(
  { ...b, cash: 0, equity: 250 },
  { ...a, gross_margin: 0.1, opex_ratio: 0.8, annual_repayment: 1e10 },
);
assert.ok(distress[0].draw > 0);
assert.equal(distress[0].cash, 0);
assert.equal(distress[0].tax, 0);
assert.ok(Math.abs(distress[0].check) < 1e-8);
const assumptions = {
  revenue_growth: 0.05,
  operating_margin: 0.2,
  tax_rate: 0.25,
  fcff_to_nopat: 0.8,
  discount_rate: 0.1,
  terminal_growth: 0.02,
  net_debt: 10,
  shares: 10,
  years: 5,
  ev_ebitda_multiple: 10,
  ebitda_margin: 0.25,
};
const scenarios = c.dcfScenarioSet(1000, assumptions);
assert.ok(scenarios[0].result.enterprise < scenarios[1].result.enterprise);
assert.ok(scenarios[1].result.enterprise < scenarios[2].result.enterprise);
const invalid = c.dcfScenarioSet(1000, {
  ...assumptions,
  discount_rate: 0.025,
  terminal_growth: 0.02,
});
assert.equal(invalid[2].result, null);
const subject = { cik: "1", sic: "7372", category: "operating" },
  peer = (cik, pe) => ({
    cik,
    sic: "7372",
    category: "operating",
    selection: { values: { pe, ev_ebitda: 10, ev_sales: 2 } },
  });
const comps = c.comparableCompanies(subject, [
  peer("1", 30),
  peer("2", 10),
  peer("2", 999),
  peer("3", 20),
  peer("4", null),
  { ...peer("5", 5), sic: "1000" },
]);
assert.equal(comps.peers.length, 3);
assert.equal(comps.medians.pe.count, 2);
assert.equal(comps.medians.pe.value, 15);
assert.equal(c.indicatorPass(peer("2", 10), { pe: 15 }).pass, true);
assert.equal(c.indicatorPass(peer("2", 10), { pe: 5 }).pass, false);
assert.equal(
  c.indicatorPass(peer("2", 10), { roic: 0.1 }).reason,
  "missing_roic",
);
const r = {
  ...peer("2", 10),
  ticker: "ABC",
  exchange: "NYSE",
  name: "Company",
  metrics: { revenue: 100, free_cash_flow: 10 },
  screens: { quality: { score: 80 } },
};
const result = c.localScan(
  [r, { ...r, cik: "3", selection: { values: { pe: 25 } } }],
  { strategy: "quality", minScore: 0, limit: 50, indicators: { pe: 15 } },
  { weights: {} },
);
assert.equal(result.basicPassed, 2);
assert.equal(result.totalMatches, 1);
assert.equal(result.rejections.threshold_pe, 1);
console.log(
  "Linked statements balance, cash/debt/equity roll-forwards, missing inputs, revolver shortfall, scenario ordering, peer deduplication and indicator funnel passed.",
);
