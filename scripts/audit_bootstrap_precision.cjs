"use strict";
// YEL-RISK-006. Synthetic acceptance challenge, never market observations.
// Run from the repository with node scripts/audit_bootstrap_precision.cjs.
// A nonzero exit means a mismatch or missing result, including exact ties.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function fraction(percent) {
  assert.match(percent, /^-?\d{1,5}(?:\.\d{1,15})?$/);
  const [whole, dec = ""] = percent.split(".");
  const denominator = 100n * 10n ** BigInt(dec.length);
  const numerator = denominator + BigInt(whole + dec);
  assert(numerator > 0n && numerator <= 101n * denominator);
  return [numerator, denominator];
}

// Compare integer products, never floating point percentage or log sums.
// Recreate the documented seeded draws using independent integer arithmetic.
function countPaths(pair, horizon) {
  assert.equal(pair.length, 2);
  assert(Number.isInteger(horizon) && horizon >= 1 && horizon <= 252);
  const factors = pair.map(fraction);
  const counts = { loss: 0, flat: 0, gain: 0 };
  let state = 77n;
  for (let i = 0; i < 2000; ++i) {
    let amount = 1n, basis = 1n;
    for (let j = 0; j < horizon; ++j) {
      state = (1664525n * state + 1013904223n) % (2n ** 32n);
      const offset = (30n * state / (2n ** 32n)) % 2n;
      const [gain, scale] = factors[Number(offset)];
      amount *= gain;
      basis *= scale;
    }
    counts[amount < basis ? "loss" : amount > basis ? "gain" : "flat"]++;
  }
  return counts;
}

function audit(app) {
  const days = [];
  for (let d = new Date("2026-09-14"); days.length < 31; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    if (![0, 6].includes(d.getUTCDay()) && day !== "2026-10-12") days.push(day);
  }
  const base = ["31.072", "-23.7060546875"];
  const results = [];
  function replay(source, pair, text) {
    const parsed = app.portfolioHistory(text, "2026-12-31", 0, days[0]);
    assert.equal(parsed.data.length, 30, "wrong session row count");
    for (const [i, row] of parsed.data.entries()) {
      assert.equal(row.day, days[i + 1]);
      assert.equal(row.r, Number(pair[i % 2]) / 100);
    }
    for (const horizon of [2, 4, 10, 20]) {
      const expected = countPaths(pair, horizon);
      const rate = app.returnBootstrap(parsed.data, horizon, 77).loss;
      results.push({ source, pair, horizon, expected, rate, pass: rate === expected.loss / 2000 });
    }
  }
  const levels = days.map((day, i) => [day, i % 2 ? "1310.72" : "1000.00", "0", "100"].join(","));
  replay("closing values", base, app.riskEntryCSV(levels.join("\n"), "values"));
  for (const pair of [base, ["25", "-20"], ["2.4", "-2.34375"], ["0", "0"],
      ["31.072", "-23.706054687501"], ["31.072", "-23.706054687499"]]) {
    const rows = days.slice(1).map((day, i) => day + "," + pair[i % 2]);
    replay("returns", pair, ["date,return_pct", ...rows].join("\n"));
  }
  return results;
}

module.exports = { countPaths, audit };
if (require.main === module) {
  const source = fs.readFileSync(path.join(__dirname, "../research/graphite.js"), "utf8");
  const app = vm.runInNewContext(source + ";({ riskEntryCSV, portfolioHistory, returnBootstrap })");
  const results = audit(app);
  const failed = results.filter(r => !r.pass);
  console.log(JSON.stringify({ synthetic: true, cases: results.length, failed: failed.length, results }));
  if (failed.length) process.exitCode = 1;
}
