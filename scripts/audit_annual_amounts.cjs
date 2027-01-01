"use strict";
// Run with an unpacked, trusted public SEC site as the sole argument.
// The site's HTML is read as data. Only this checkout's JS is executed.
// Alterations are in-memory negative controls. Never publish their values.
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const assert = require("node:assert/strict");

async function audit(root, code) {
  const read = name => fs.readFileSync(path.join(root, name), "utf8");
  const manifest = JSON.parse(read("refresh.json"));
  const line = read("index.html").split("\n").find(s => s.startsWith("const report="));
  assert(line, "Expected the SEC report declaration");
  const report = JSON.parse(line.slice("const report=".length).trim().replace(/;$/, ""));
  assert(report.sec_issuers && report.snapshot_id && report.data_build_id);
  assert.equal(manifest.snapshot_id, report.snapshot_id);
  assert.equal(manifest.as_of, report.as_of);
  const issuers = new Map([["MSFT", "0000789019"], ["AAPL", "0000320193"]]);
  const targets = new Map();
  let rows = 0;
  for (const name of fs.readdirSync(path.join(root, "index-data")).sort()) {
    if (!/^chunk-[0-9]+\.json$/.test(name)) continue;
    const data = JSON.parse(read("index-data/" + name));
    assert.equal(data.build_id, report.data_build_id);
    for (const row of data.rows) {
      rows++;
      if (!issuers.has(row.ticker)) continue;
      assert.equal(issuers.get(row.ticker), row.cik);
      assert(!targets.has(row.ticker), "ambiguous listing");
      targets.set(row.ticker, row);
    }
  }
  assert.equal(rows, report.row_count);
  assert.equal(targets.size, issuers.size);
  let pending;
  const fetch = async (name, options) => {
    assert.equal(name, pending.path);
    assert.equal(options.mode, "same-origin");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    return { ok: true, json: async () => structuredClone(pending.packet) };
  };
  const api = vm.runInNewContext(code + ";({verifiedAnnualHistory})", {report, fetch});
  const controls = [];
  for (const [ticker, row] of targets) {
    const filename = "index-financials/" + row.cik + ".json";
    assert.equal(row.history_path, filename);
    const packet = JSON.parse(read(filename));
    const replay = async input => {
      pending = { path: filename, packet: input };
      return (await api.verifiedAnnualHistory(row)).history[0];
    };
    const clean = await replay(packet);
    assert.equal(clean.period_end, row.period_end);
    const start = controls.length;
    for (const key of ["current_assets", "current_liabilities", "revenue", "operating_income",
        "capex", "net_income", "debt_current", "liabilities", "operating_cash"]) {
      const amount = row.metrics[key];
      if (!Number.isFinite(amount)) continue;
      assert.equal(clean.values[key], amount);
      assert.deepEqual(clean.evidence[key], row.evidence[key]);
      const altered = structuredClone(packet);
      altered.history[0].values[key] += 100000000;
      if (key === "capex" && Number.isFinite(altered.history[0].values.free_cash_flow))
        altered.history[0].values.free_cash_flow -= 100000000;
      let pass;
      try {
        const checked = await replay(altered);
        pass = checked.values[key] == null && !checked.evidence[key] &&
          (!["capex", "operating_cash"].includes(key) || checked.values.free_cash_flow == null);
      } catch (e) {
        if (!/History does not match this issuer and snapshot/.test(e.message)) throw e;
        pass = true;
      }
      assert.equal((await replay(packet)).values[key], amount, "clean retry must recover");
      controls.push({ticker, key, pass});
    }
    assert(controls.length > start, "No comparable observations for " + ticker);
  }
  return { snapshot: report.snapshot_id, as_of: report.as_of, rows,
    synthetic_changes: controls.length, failures: controls.filter(c => !c.pass).length, controls };
}
module.exports = {audit};
if (require.main === module) {
  assert.equal(process.argv.length, 3, "Supply the local archived SEC site directory");
  const code = ["model_suite", "valuation", "terminal", "funnel"]
    .map(m => fs.readFileSync(path.join(__dirname, "../research/", m + ".js"), "utf8")).join("\n");
  audit(process.argv[2], code).then(result => {
    console.log(JSON.stringify(result));
    if (result.failures) process.exitCode = 1;
  }).catch(err => { console.error(err.message); process.exitCode = 1; });
}
