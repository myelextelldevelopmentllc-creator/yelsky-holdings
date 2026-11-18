const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const context = vm.createContext({ console });
vm.runInContext(
  fs.readFileSync("research/workbench.js", "utf8") +
    "\n" +
    fs.readFileSync("research/scan.js", "utf8"),
  context,
);
const spec = { weights: { margin: 0.5, cash: 0.5 }, min_weight_coverage: 0.75 };
const config = { strategy: "quality", limit: 2, minScore: 0 };
const row = (ticker, score, fcf = 10) => ({
  ticker,
  name: ticker,
  exchange: "NYSE",
  sic: "7372",
  metrics: {
    revenue: 100,
    operating_income: 20,
    free_cash_flow: fcf,
    assets: 100,
    liabilities: 40,
  },
  market_price: { close: 50 },
  screens: {
    quality: {
      score,
      reason: score === null ? "annual_facts_missing" : "screened",
      components: { margin: { percentile: 90 }, cash: { percentile: 20 } },
    },
  },
});
const rows = [row("A", 50), row("B", 80), row("C", null), row("D", 70, null)],
  before = JSON.stringify(rows);
let result = context.localScan(rows, config, spec);
assert.equal(result.totalMatches, 3);
assert.equal(result.matches.length, 2);
assert.equal(result.matches[0].row.ticker, "B");
assert.equal(result.candidates, 4);
assert.equal(result.rejections.annual_facts_missing, 1);
result = context.localScan(rows, { ...config, minFcf: 5 }, spec);
assert.equal(result.totalMatches, 2);
assert.equal(result.rejections.missing_required_input, 1);
result = context.localScan(
  rows,
  { ...config, weights: { margin: 1, cash: 0 } },
  spec,
);
assert.equal(result.matches[0].score, 90);
assert.equal(result.totalMatches, 3);
result = context.localScan(rows, { ...config, minMargin: 0.25 }, spec);
assert.equal(result.totalMatches, 0);
for (const bad of [
  { limit: 251 },
  { limit: 1.5 },
  { minScore: 101 },
  { weights: { unknown: 1 } },
  { weights: { margin: 0 } },
  { minPrice: 100, maxPrice: 50 },
])
  assert.throws(() => context.localScan(rows, { ...config, ...bad }, spec));
assert.equal(
  JSON.stringify(rows),
  before,
  "Published rankings must not be mutated",
);
const many = Array.from({ length: 5000 }, (_, i) => row("TEST" + i, 50));
result = context.localScan(many, { ...config, limit: 50 }, spec);
assert.equal(result.totalMatches, 5000);
assert.equal(result.matches.length, 50);
console.log(
  "Scan eligibility, missing inputs, weights, bounds, immutability, ranking and 5,000-candidate limit passed.",
);

const withoutEstimates = context.localScan(
  [{ ...rows[0], market_cap_provenance: { estimated: true } }, rows[1]],
  { ...config, excludeEstimatedCaps: true },
  spec,
);
assert.equal(withoutEstimates.totalMatches, 1);
assert.equal(withoutEstimates.rejections.estimated_cap_excluded, 1);
const trailingRequired = context.localScan(
  [{ ...rows[0], trailing: { status: "available", free_cash_flow: -3 } },
   { ...rows[1], trailing: { status: "available", free_cash_flow: 4 } },
   rows[3]],
  { ...config, positiveTrailingFcf: true },
  spec,
);
assert.equal(trailingRequired.totalMatches, 1);
assert.equal(trailingRequired.rejections.positive_trailing_cash_flow_required, 2);
