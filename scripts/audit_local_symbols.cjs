"use strict";
// YEL-CORE-020 / YEL-UI-028. Offline SEC preview parity. No provider calls.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");

function audit(root, source) {
  const read = file => fs.readFileSync(path.join(root, file), "utf8");
  const header = read("index.html").split("\n").find(s => s.startsWith("const report="));
  const report = JSON.parse(header.slice("const report=".length).trim().replace(/;$/, ""));
  const meta = JSON.parse(read("refresh.json"));
  assert(meta.snapshot_id && report.data_build_id);
  assert.equal(report.snapshot_id, meta.snapshot_id);
  assert.equal(report.as_of, meta.as_of);
  const rows = [];
  for (const name of fs.readdirSync(path.join(root, "index-data")).sort()) {
    if (!/^chunk-\d+\.json$/.test(name)) continue;
    const chunk = JSON.parse(read("index-data/" + name));
    assert.equal(chunk.build_id, report.data_build_id);
    rows.push(...chunk.rows);
  }
  assert.equal(rows.length, report.row_count);
  assert(rows.length > 0);
  const code = source.slice(source.indexOf("function bulkSymbols("), source.indexOf("function bulkCandidates("));
  const {parse, outbound} = vm.runInNewContext(code +
    ";({parse:bulkSymbols,outbound:typeof bulkExternalSymbols==='function'?bulkExternalSymbols:null})");
  let missing = 0, local = 0, providerMismatches = 0;
  const preview = tickers => parse("ticker\n" + tickers.join("\n"), rows);
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100).map(r => r.ticker);
    const expected = new Set(chunk.filter(s => /^[A-Z][A-Z0-9.]{0,11}$/.test(s)));
    const parsed = preview(chunk);
    assert.equal(parsed.length, chunk.length);
    parsed.forEach((r,j) => {
      assert.equal(r.line, j+2);
      assert.equal(r.raw, chunk[j]);
      if (r.symbol !== chunk[j]) missing++;
      else if (!expected.has(r.symbol)) local++;
    });
    if (!outbound || JSON.stringify(outbound(parsed)) !== JSON.stringify([...expected])) providerMismatches++;
  }
  const sample = preview(["brk-b", "BRK.B", "MSFT", "MSFT", "=A2", "-A", "A/B", "X--Y", "", "BRK-B"]);
  assert(sample.slice(4,9).every(r => r.symbol === null));
  assert.equal(sample[1].symbol, "BRK.B");
  assert.throws(() => preview(Array(101).fill("A")));
  assert.throws(() => parse("ticker,venue\nA,N", rows));
  const batch = outbound ? [...outbound(sample)] : null;
  const dashed = rows.filter(r => r.ticker === "BRK-B");
  assert(dashed.length > 0);
  const ok = missing === 0 && providerMismatches === 0 &&
    sample[0].symbol === "BRK-B" && sample[9].symbol === "BRK-B" &&
    JSON.stringify(batch) === JSON.stringify(["BRK.B","MSFT"]);
  return {as_of: meta.as_of, snapshot: meta.snapshot_id, rows: rows.length,
    missed_local_rows: missing, local_only_rows: local, batches_without_verified_separation: providerMismatches,
    passed: ok};
}
module.exports = {audit};
if (require.main === module) {
  assert.equal(process.argv.length, 3, "Supply the local SEC site directory");
  const result = audit(process.argv[2], fs.readFileSync(path.join(__dirname, "../research/interface.js"), "utf8"));
  console.log(JSON.stringify(result));
  if (!result.passed) process.exitCode = 1;
}
