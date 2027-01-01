"use strict";
// Exercise the independent benchmark itself. Run the audit CLI separately
// to check a particular Graphite revision against the benchmark.
const assert = require("node:assert/strict");
const { countPaths, audit } = require("../scripts/audit_bootstrap_precision.cjs");

const reciprocal = ["31.072", "-23.7060546875"];
assert.deepEqual(countPaths(reciprocal, 2), { loss: 478, flat: 1020, gain: 502 });
assert.deepEqual(countPaths(["25", "-20"], 2), countPaths(reciprocal, 2));
assert.deepEqual(countPaths(["2.4", "-2.34375"], 20), { loss: 803, flat: 387, gain: 810 });
assert.equal(countPaths(["0", "0"], 4).flat, 2000);
assert.equal(countPaths(["-0.000000000001", "-0.000000000001"], 1).loss, 2000);
assert.equal(countPaths(["0.000000000001", "0.000000000001"], 1).gain, 2000);
assert.equal(countPaths(["31.072", "-23.706054687501"], 2).loss, 1498);
assert.equal(countPaths(["31.072", "-23.706054687499"], 2).gain, 1522);
assert.equal(countPaths(["25", "-20"], 3).flat, 0);
assert.throws(() => countPaths(["1e-8", "-0.01"], 2));
assert.throws(() => countPaths(["-100", "0"], 2));
assert.throws(() => countPaths(["1", "0"], 0));
const broken = {
  riskEntryCSV: () => "",
  portfolioHistory: () => ({ data: [] }),
  returnBootstrap: () => ({loss: 0}),
};
assert.throws(() => audit(broken), /row count/);
console.log("Bootstrap oracle passed 13 controls including the break-even boundary.");
